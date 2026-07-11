"""
Database router for complete isolation between Masvingo and Mutare.

- Mutare LoRaWAN models (app_label='mutare') → 'mutare' database
- Everything else (api, auth, django core)       → 'default' database

This ensures zero data mixing between the two projects.
"""


class MutareDBRouter:
    """Route mutare app models to the mutare database."""

    mutare_app = 'mutare'

    def db_for_read(self, model, **hints):
        if model._meta.app_label == self.mutare_app:
            return 'mutare'
        return 'default'

    def db_for_write(self, model, **hints):
        if model._meta.app_label == self.mutare_app:
            return 'mutare'
        return 'default'

    def allow_relation(self, obj1, obj2, **hints):
        # Allow relations within the same database
        db1 = 'mutare' if obj1._meta.app_label == self.mutare_app else 'default'
        db2 = 'mutare' if obj2._meta.app_label == self.mutare_app else 'default'
        return db1 == db2

    def allow_migrate(self, db, app_label, model_name=None, **hints):
        if app_label == self.mutare_app:
            return db == 'mutare'
        # Default app models only migrate to default db
        return db == 'default'
