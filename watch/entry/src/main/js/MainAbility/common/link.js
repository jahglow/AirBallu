import { P2pClient, Message, Builder } from './wearengine.js';
import peer from './peer.js';

var client;
var timer;
var count = 0;
var version = 0;

function stop() {
	version++;
	clearTimeout(timer);
	if (client) {
		try {
			client.unregisterReceiver({ onSuccess: function () {}, onFailure: function () {} });
		} catch (ignore) {}
		client = null;
	}
}

function start(receive, ready, fail) {
	stop();
	if (peer.sha.length !== 64) { fail('Настройте подпись'); return; }
	var epoch = version;
	try {
		client = new P2pClient();
		// SDK resolves its OS service version asynchronously.
		count = 0;
		function attach() {
			if (version !== epoch) return;
			if (!client.version) {
				if (++count < 12) timer = setTimeout(attach, 100);
				else fail('Нет Wear Engine');
				return;
			}
			try {
				client.setPeerPkgName(peer.pkg);
				client.setPeerFingerPrint(peer.sha);
				client.registerReceiver({
					onSuccess: function () { if (epoch === version) ready(); },
					onFailure: function () { if (epoch === version) fail('Нет связи'); },
					onReceiveMessage: function (raw) {
						if (epoch === version && typeof raw === 'string') receive(raw);
					}
				});
			} catch (ignore) { fail('Ошибка Wear Engine'); }
		}
		timer = setTimeout(attach, 100);
	} catch (ignore) { fail('Нет Wear Engine'); }
}

function send(body, fail) {
	var epoch = version;
	try {
		var b = new Builder();
		b.setDescription(body);
		var m = new Message();
		m.builder = b;
		client.send(m, {
			onFailure: function () { if (epoch === version) fail(); },
			onSuccess: function () {},
			onSendProgress: function () {},
			onSendResult: function (result) { if (epoch === version && result.code !== 207) fail(); }
		});
	} catch (ignore) { fail(); }
}
export default { start: start, stop: stop, send: send };
