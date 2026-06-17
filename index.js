/**
 * webrtc-ip-leak — detect IP addresses leaked by the browser's WebRTC stack.
 *
 * WebRTC can expose your real local and public IP addresses to a web page via
 * ICE candidate gathering, even when a VPN or proxy is active. This tiny,
 * zero-dependency helper runs entirely in the browser and returns the IPs it
 * was able to observe, so you can warn users or test a VPN's WebRTC leak
 * protection. No data leaves the client.
 *
 * @param {Object} [options]
 * @param {number} [options.timeout=1500] ms to gather ICE candidates
 * @param {Array}  [options.iceServers]   custom STUN/TURN servers
 * @returns {Promise<{supported:boolean, ips:string[], local:string[], public:string[]}>}
 */
function detectWebRTCLeak(options) {
  options = options || {};
  var timeout = options.timeout || 1500;
  return new Promise(function (resolve) {
    var RTCPeerConnection =
      (typeof window !== "undefined") &&
      (window.RTCPeerConnection || window.webkitRTCPeerConnection || window.mozRTCPeerConnection);
    if (!RTCPeerConnection) {
      resolve({ supported: false, ips: [], local: [], public: [] });
      return;
    }
    var ips = {};
    var pc = new RTCPeerConnection({
      iceServers: options.iceServers || [{ urls: "stun:stun.l.google.com:19302" }],
    });
    try { pc.createDataChannel(""); } catch (e) {}
    var ipRe = /((\d{1,3}(\.\d{1,3}){3})|([a-f0-9]{1,4}(:[a-f0-9]{0,4}){2,7}))/i;

    function collect(candidate) {
      if (!candidate) return;
      var m = candidate.match(ipRe);
      if (m && m[0]) ips[m[0]] = true;
    }
    pc.onicecandidate = function (e) {
      if (e && e.candidate) collect(e.candidate.candidate);
    };
    pc.createOffer().then(function (o) { return pc.setLocalDescription(o); }).catch(function () {});

    setTimeout(function () {
      try { pc.close(); } catch (e) {}
      var all = Object.keys(ips);
      function isPrivate(ip) {
        return (
          /^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip) ||
          /^(::1|fe80:|fc|fd)/i.test(ip) ||
          /\.local$/i.test(ip)
        );
      }
      resolve({
        supported: true,
        ips: all,
        local: all.filter(isPrivate),
        public: all.filter(function (ip) { return !isPrivate(ip); }),
      });
    }, timeout);
  });
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { detectWebRTCLeak: detectWebRTCLeak };
}
