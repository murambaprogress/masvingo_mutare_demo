from django.test import SimpleTestCase

from api.services.ai_analytics import answer_monitoring_question, forecast_series


class ForecastSeriesTests(SimpleTestCase):
    def test_falling_series_projects_lower_levels(self):
        points = [{'level_percent': 80 - index, 'timestamp': str(index)} for index in range(24)]
        result = forecast_series(points)
        self.assertEqual(result['status'], 'ok')
        self.assertEqual(result['trend'], 'falling')
        self.assertLess(result['forecasts'][2]['level_percent'], result['current_level_percent'])

    def test_forecasts_are_clamped_to_physical_percent_range(self):
        points = [{'level_percent': index * 10, 'timestamp': str(index)} for index in range(12)]
        result = forecast_series(points)
        self.assertTrue(all(0 <= item['level_percent'] <= 100 for item in result['forecasts']))

    def test_empty_series_is_reported(self):
        self.assertEqual(forecast_series([]), {'status': 'no_data', 'forecasts': []})

    def test_navigation_does_not_require_model(self):
        result = answer_monitoring_question('Take me to the live sensor feed')
        self.assertEqual(result['source'], 'system_navigation')
        self.assertEqual(result['navigation']['route'], '/debug/live-feed')

    def test_off_topic_question_is_fenced(self):
        result = answer_monitoring_question('Write a poem about outer space')
        self.assertEqual(result['source'], 'scope_guard')
        self.assertIsNone(result['navigation'])
