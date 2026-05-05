/**
 * Auth Guard — include on any page that requires authentication.
 * If the user is not logged in, they are redirected to /login with
 * a redirect parameter so they return here after authenticating.
 */
(function () {
  fetch('/api/auth/me')
    .then(function (res) { return res.json(); })
    .then(function (data) {
      if (!data.user) {
        var returnTo = encodeURIComponent(window.location.pathname + window.location.search);
        window.location.replace('/login?redirect=' + returnTo);
      }
    })
    .catch(function () {
      var returnTo = encodeURIComponent(window.location.pathname + window.location.search);
      window.location.replace('/login?redirect=' + returnTo);
    });
})();
