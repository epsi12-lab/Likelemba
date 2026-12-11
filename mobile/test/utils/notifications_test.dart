import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:likelemba/utils/notifications.dart';

void main() {
  test('pastille', () {
    expect(unreadBadge(0), isNull);
    expect(unreadBadge(3), '3');
    expect(unreadBadge(12), '9+');
  });

  test('icônes', () {
    expect(notificationIcon('REMINDER'), Icons.alarm);
    expect(notificationIcon('SWAP_DECIDED'), Icons.swap_vert);
    expect(notificationIcon('inconnu'), Icons.notifications_none);
  });
}
