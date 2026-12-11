import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/widgets/member_avatar.dart';

void main() {
  test('initiales', () {
    expect(initialsOf('Jean Kabongo Mbuyi'), 'JM');
    expect(initialsOf('chloé'), 'CH');
    expect(initialsOf('  '), '?');
    expect(initialsOf('Élodie Ngoma'), 'ÉN');
  });
}
