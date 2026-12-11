import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/api_error.dart';

DioException _apiError(Object? data, {int status = 400}) {
  final options = RequestOptions(path: '/test');
  return DioException(
    requestOptions: options,
    response: Response(requestOptions: options, statusCode: status, data: data),
    type: DioExceptionType.badResponse,
  );
}

void main() {
  group('apiErrorMessage', () {
    test("reprend le message rédigé par l'API", () {
      expect(apiErrorMessage(_apiError({'message': 'Numéro ou PIN incorrect'})),
          'Numéro ou PIN incorrect');
    });

    test('assemble les erreurs de validation', () {
      expect(
        apiErrorMessage(_apiError({'message': ['Champ A invalide', 'Champ B invalide']})),
        'Champ A invalide\nChamp B invalide',
      );
    });

    test("donne un message clair sans connexion", () {
      final error = DioException(
        requestOptions: RequestOptions(path: '/test'),
        type: DioExceptionType.connectionError,
      );
      expect(apiErrorMessage(error), contains('connexion internet'));
    });

    test('utilise le message de repli pour une erreur inconnue', () {
      expect(apiErrorMessage(Exception('boom'), fallback: 'Repli'), 'Repli');
    });
  });
}
