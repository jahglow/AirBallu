module.exports = function turbo(js, hml, css, replaceOnce) {
  js = replaceOnce(js,'var modes;',`var deadlines = {}, turboTimer, turboRequest;

function trackTurbo(a) {
    var now = Date.now();
    for (var i = 0; i < a.r.length; i++) {
        var row = a.r[i], key = '#' + row[0];
        if (row[2] !== 4) {
            if (row[2] >= 0) delete deadlines[key];
        } else if (row[0] === a.u) {
            if (typeof a.turbo === 'number' && a.turbo >= 0 && a.turbo <= 900) {
                deadlines[key] = now + a.turbo * 1000;
            } else if (!a.e && turboRequest === a.u) {
                deadlines[key] = now + 900000;
            }
        }
    }
}

function countdown(view) {
    clearTimeout(turboTimer);
    var ms = deadlines['#' + selected] - Date.now();
    if (view.screen !== 1 || view.ac || !current || current[2] !== 4 || !(ms > 0)) {
        view.countdown = '';
        return;
    }
    var s = Math.min(900, Math.ceil(ms / 1000));
    view.countdown = Math.floor(s / 60) + ':' + (s % 60 < 10 ? '0' : '') + (s % 60);
    turboTimer = setTimeout(function() { countdown(view); }, (ms - 1) % 1000 + 1);
}

var modes;`);
  js = replaceOnce(js, 'data: {', "data: { countdown:'',");
  js = replaceOnce(js, 'stop: function() {', "stop: function() {\n        clearTimeout(turboTimer); this.countdown = '';");
  js = replaceOnce(js, 'if (this.ac) q.a = 1;', `if (this.ac) q.a = 1;
        turboRequest = writing && !this.ac && q.k === 'm' && q.x === 4 ? q.d : '';`);
  js = replaceOnce(js, 'quiet = 0;\n\t\tvar same', 'if (!this.ac) trackTurbo(a);\n        quiet = 0;\n\t\tvar same');
  js = replaceOnce(js, 'if (!same) this.updateView();', 'if (!same) this.updateView(); else countdown(this);');
  js = replaceOnce(js, 'current = find(selected);', 'current = find(selected);\n        countdown(this);');
  hml = replaceOnce(hml, '<div class="touch">', '<text class="countdown">{{countdown}}</text>\n        <div class="touch">');
  css = replaceOnce(css, '\n.roomTitle {', '\n.countdown { width:110px; height:26px; top:4px; left:178px; font-size:21px; color:#58edd1; text-align:center; }\n.roomTitle {');
  css = replaceOnce(css, '    .face {', '    .countdown { top:11px; left:149px; }\n    .face {');
  return {js,hml,css};
};
