// CookieBanned "nobody rang". Runs inside the page before the site's own scripts.
// Some websites ask to send you notifications, or to sign you in with Google, the second you arrive.
// If you clicked something first, they may ask. If you did not, the answer is no, and no box appears.
(() => {
  'use strict';
  const invited = () => !!(navigator.userActivation && navigator.userActivation.isActive);
  const tell = (what) => {
    try {
      window.dispatchEvent(new CustomEvent('__cb_ask', { detail: what }));
    } catch (e) {}
  };

  // "This site wants to: Show notifications"
  try {
    const N = window.Notification;
    if (N && N.requestPermission) {
      const real = N.requestPermission;
      N.requestPermission = function requestPermission(cb) {
        if (N.permission !== 'default' || invited()) return real.apply(this, arguments);
        tell('bell');
        // The same answer a site gets when you close the box without choosing.
        if (typeof cb === 'function') setTimeout(() => cb('default'), 0);
        return Promise.resolve('default');
      };
    }
    if (window.PushManager) {
      const real = PushManager.prototype.subscribe;
      PushManager.prototype.subscribe = function subscribe() {
        if (!N || N.permission !== 'default' || invited()) return real.apply(this, arguments);
        tell('bell');
        return Promise.reject(new DOMException('Registration failed - permission denied', 'NotAllowedError'));
      };
    }
  } catch (e) {}

  // "Sign in to this site with google.com"
  try {
    if (window.CredentialsContainer) {
      const real = CredentialsContainer.prototype.get;
      CredentialsContainer.prototype.get = function get(options) {
        if (!options || !options.identity || invited()) return real.apply(this, arguments);
        tell('signin');
        return Promise.reject(new DOMException('Error retrieving a token.', 'NetworkError'));
      };
    }
  } catch (e) {}
})();
