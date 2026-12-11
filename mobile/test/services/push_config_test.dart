import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/services/push_service.dart';

void main() {
  test('sans configuration Firebase, le push est simplement désactivé', () {
    expect(PushConfig.options(), isNull);
  });
}
