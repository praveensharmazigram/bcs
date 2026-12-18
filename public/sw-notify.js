/* Business Card Scanner (BCS) · © 2026 Praveen Sharma. All rights reserved. */
/* v0.14: tapping a BCS notification opens (or brings forward) the app on the screen the notification is about. */
self.addEventListener('notificationclick', function (e) {
  e.notification.close();
  var target = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (list) {
    for (var i = 0; i < list.length; i++) {
      var c = list[i];
      if (c.url.indexOf(self.registration.scope) === 0) {
        return c.focus().then(function (w) { return w && w.navigate ? w.navigate(target) : w; }).catch(function () { return self.clients.openWindow(target); });
      }
    }
    return self.clients.openWindow(target);
  }));
});
