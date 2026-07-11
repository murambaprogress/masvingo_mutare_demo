from decimal import Decimal, InvalidOperation
import re
from django.utils import timezone

from django.db import transaction
from django.shortcuts import get_object_or_404
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework import status

from .models import BillingDocument, BillingSequence, BillingStatusEvent


def _amounts(document):
    subtotal = Decimal('0')
    for item in document.items:
        try:
            subtotal += Decimal(str(item.get('price', 0))) * Decimal(str(item.get('quantity', 0)))
        except (InvalidOperation, TypeError):
            pass
    discount = subtotal * document.discount_percent / Decimal('100')
    return {'subtotal': str(subtotal.quantize(Decimal('.01'))),
            'discount': str(discount.quantize(Decimal('.01'))),
            'total': str((subtotal - discount).quantize(Decimal('.01')))}


def _serialize(document):
    return {
        'id': document.id, 'document_type': document.document_type, 'number': document.number,
        'status': document.status, 'client_name': document.client_name,
        'client_email': document.client_email, 'client_address': document.client_address,
        'issue_date': document.issue_date, 'due_date': document.due_date,
        'currency': document.currency, 'items': document.items,
        'discount_percent': str(document.discount_percent), 'notes': document.notes,
        'company_details': document.company_details, 'share_token': document.share_token,
        'created_at': document.created_at, 'updated_at': document.updated_at,
        'status_events': [
            {'status': event.status, 'note': event.note, 'created_at': event.created_at}
            for event in document.status_events.all()
        ],
        **_amounts(document),
    }


def _payload(data):
    required = ('document_type', 'client_name', 'issue_date', 'items')
    missing = [key for key in required if not data.get(key)]
    if missing:
        raise ValueError(f"Required: {', '.join(missing)}")
    if data['document_type'] not in dict(BillingDocument.DOCUMENT_TYPES):
        raise ValueError('Invalid document type')
    items = data['items']
    if not isinstance(items, list) or not items:
        raise ValueError('At least one line item is required')
    for item in items:
        if not item.get('description'):
            raise ValueError('Every line item needs a description')
        Decimal(str(item.get('price', 0)))
        Decimal(str(item.get('quantity', 0)))
    return {
        'document_type': data['document_type'],
        'client_name': data['client_name'].strip(), 'client_email': data.get('client_email', '').strip(),
        'client_address': data.get('client_address', '').strip(), 'issue_date': data['issue_date'],
        'due_date': data.get('due_date') or None, 'currency': data.get('currency', 'USD').upper(),
        'items': items, 'discount_percent': Decimal(str(data.get('discount_percent', 0))),
        'notes': data.get('notes', ''), 'company_details': data.get('company_details', {}),
    }


def _company_prefix(company_details):
    name = company_details.get('name') or company_details.get('key') or 'Company'
    letters = re.sub(r'[^A-Za-z0-9]', '', name).upper()
    return (letters[:3] or 'COM').ljust(3, 'X')


def _next_number(owner, document_type, company_key, company_details):
    document_prefix = 'INV' if document_type == 'invoice' else 'QUO'
    company_prefix = _company_prefix(company_details)
    year = timezone.localdate().year
    pattern = re.compile(rf'^(?:{company_prefix}-)?{document_prefix}-{year}-(\d+)$')
    sequence, created = BillingSequence.objects.select_for_update().get_or_create(
        owner=owner, company_key=company_key, document_type=document_type, year=year,
    )
    if created:
        for number in BillingDocument.objects.filter(
            owner=owner, document_type=document_type
        ).values_list('number', flat=True):
            match = pattern.match(number)
            if match:
                sequence.last_number = max(sequence.last_number, int(match.group(1)))
    sequence.last_number += 1
    sequence.save(update_fields=['last_number'])
    return f'{company_prefix}-{document_prefix}-{year}-{sequence.last_number:03d}'


@api_view(['GET', 'POST'])
@permission_classes([IsAuthenticated])
def documents(request):
    if request.method == 'GET':
        queryset = BillingDocument.objects.filter(owner=request.user).prefetch_related('status_events')
        kind = request.query_params.get('type')
        if kind:
            queryset = queryset.filter(document_type=kind)
        return Response([_serialize(item) for item in queryset])
    try:
        with transaction.atomic():
            values = _payload(request.data)
            company_details = values.get('company_details', {})
            company_key = company_details.get('key', 'hydrogeospatial')
            values['number'] = _next_number(
                request.user, values['document_type'], company_key, company_details
            )
            document = BillingDocument.objects.create(owner=request.user, **values)
            BillingStatusEvent.objects.create(document=document, status='draft', note='Document created')
        return Response(_serialize(document), status=status.HTTP_201_CREATED)
    except (ValueError, InvalidOperation) as exc:
        return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['GET', 'PATCH', 'DELETE'])
@permission_classes([IsAuthenticated])
def document_detail(request, document_id):
    document = get_object_or_404(
        BillingDocument.objects.prefetch_related('status_events'), id=document_id, owner=request.user
    )
    if request.method == 'GET':
        return Response(_serialize(document))
    if request.method == 'DELETE':
        document.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)
    try:
        values = _payload({**_serialize(document), **request.data})
        values['number'] = document.number
        for key, value in values.items():
            setattr(document, key, value)
        document.save()
        return Response(_serialize(document))
    except (ValueError, InvalidOperation) as exc:
        return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)


@api_view(['POST'])
@permission_classes([IsAuthenticated])
def document_status(request, document_id):
    document = get_object_or_404(BillingDocument, id=document_id, owner=request.user)
    next_status = request.data.get('status')
    if next_status not in dict(BillingDocument.STATUS_CHOICES):
        return Response({'detail': 'Invalid status'}, status=status.HTTP_400_BAD_REQUEST)
    document.status = next_status
    document.save(update_fields=['status', 'updated_at'])
    BillingStatusEvent.objects.create(
        document=document, status=next_status, note=request.data.get('note', '')[:255]
    )
    return Response(_serialize(BillingDocument.objects.prefetch_related('status_events').get(id=document.id)))


@api_view(['GET'])
@permission_classes([AllowAny])
def shared_document(request, share_token):
    document = get_object_or_404(
        BillingDocument.objects.prefetch_related('status_events'), share_token=share_token
    )
    if document.status == 'sent':
        document.status = 'viewed'
        document.save(update_fields=['status', 'updated_at'])
        BillingStatusEvent.objects.create(document=document, status='viewed', note='Opened from shared link')
    return Response(_serialize(document))
