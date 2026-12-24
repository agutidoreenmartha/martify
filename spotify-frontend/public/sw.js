// A tiny service worker. It caches nothing and changes nothing.
// It only exists because some browsers want one before they offer "Install app".
self.addEventListener("fetch", () => {});
