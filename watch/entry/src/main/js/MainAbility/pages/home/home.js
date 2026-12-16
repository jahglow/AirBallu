import link from '../../common/link.js';
import app from '@system.app';

var modes = ['Выключен','Ручной','Авто','Ночь','Турбо'];
var acModes = ['Выключен','Авто','Холод','Осушение','Тепло','Вентиляция'];
var acIcons = ['','autoOnly','snow','dry','sun','fan'];
var acMarks = ['leaf','shield','quiet','ions','turbo','moon'];
var acOrder = [0,3,4,5,1,2];
// Preserve actual Hommyn IDs. Value 1 is silent on ASP-200S.
var sendingSong = -1;
var music = ['Выкл','','Море','Лес','Птицы','Костёр'];
function chartHour(now,ago) {
	var h = new Date(now - ago*3600000).getHours();
	return (h < 10 ? '0' : '') + h;
}
function songPreview() {
	return pendingChoice&&pendingChoice.k==='l'&&pendingChoice.d===selected ? pendingChoice.x : writing ? sendingSong : -1;
}
function nextSong(x) { return x < 2 ? 2 : x===5 ? 0 : x+1; }
var art = '/common/art/';
var errors = {
	locked: 'Только чтение',offline: 'Нет связи',stale: 'Данные изменились',
	missing: 'Нет комнаты',unconfirmed: 'Нет ответа',rejected: 'Отклонено',
	busy: 'Подождите',unsupported: 'Недоступно'
};
var green = '#58edd1';
var gray = '#a8b7c8';
var amber = '#ffb66c';
var rows = [],other = [],selected = '',writable = false,current;
var cached,until,entering;
var quiet = 0,poll,limit,noteTimer,ticket,draft,online = false;
var drag,serial = 0,lastSwipe = 0,tempTimer,metric = 6,loadingHistory = false;
var choiceTimer,pendingChoice,writing = false;
var extras = [],reset,menuKey,switchList;
var flowNames = ['Авто','Рециркуляция','С улицы'];
var flowIcons = ['auto','recirc','wind','auto'];
function quality(kind,v) {
	if (typeof v!=='number'||!isFinite(v)||v < 0||(!kind&&!v)) return gray;
	var low = !kind ? 799 : kind===10 ? 54 : 9;
	var high = !kind ? 1199 : kind===10 ? 154 : 35;
	return v <= low ? '#00b377' : v <= high ? '#eb933d' : '#e64548';
}
function ago(age) { return age < 60 ? age + ' мин' : Math.floor(age / 60) + ' ч'; }
function flow(r) { return r[2]===2 ? 0 : r[2]===1&&r[7] >= 0 ? 2 - r[7] : 3; }
// Wire IDs in display order: Auto 0,intake 2,recirculation 1.
function nextFlow(f) { return f===0 ? 2 : f===2 ? 1 : 0; }
function formatTemp(v) { return v===-1000 ? '–' : String(v / 10).replace('.',','); }
function roomFont(name,title) {
	var len = name.length;
	if (title) return len <= 9 ? '28px' : len <= 11 ? '23px' : len <= 13 ? '20px' : '17px';
	return len <= 12 ? '24px' : len <= 14 ? '21px' : '19px';
}

function validRows(group,size) {
	if (!Array.isArray(group)||group.length > 4) return false;
	for (var i = 0; i < group.length; i++) {
		var r = group[i];
		if (!Array.isArray(r)||(r.length!==size&&!(size===7&&r.length===8))) return false;
	}
	return true;
}
function valid(s) {
	if (!s||!Array.isArray(s.h)||s.h.length!==24 ||
		typeof s.now!=='number'||typeof s.age!=='number') return false;
	for (var i = 0; i < 24; i++) if (typeof s.h[i]!=='number') return false;
	return true;
}
function find(id) {
	for (var i = 0; i < rows.length; i++) if (rows[i][0]===id) return rows[i];
	return null;
}
function item(name,icon,key,value,old,active,detail) {
	return { normal:true,filter:false,opacity:1,name: name,icon: art + icon + '.png',key: key,value: value,old: old,
		color: active ? '#103b3b' : '#151f2c',ink: active ? green : '#f4f7ff',
		mark: detail||(active ? '✓' : '') };
}
function acOptions(m) {
	var names = ['Влево-вправо','Вверх-вниз','Экономия','Защита от грибка','Самоочистка',
		'Тихий режим','Ионизация','Турбо','Ночной','Подсветка дисплея','Звук кнопок'];
	var icons = ['swingH','swingV','leaf','shield','clean','quiet','ions','turbo','moon','display','sound'];
	var list = [];
	for (var i = 0; i < names.length; i++) {
		var x = extras[i],key = 'hvegcqiundb'.charAt(i);
		if (key==='b'&&x!==0&&x!==1) continue;
		var ok = (x===0||x===1)&&(i===3||i===4 ? !m : m > 0);
		if (i===2) ok = ok&&m===2;
		if (i===7) ok = ok&&(m===2||m===4)&&(x||extras[8]!==1);
		if (i===8) ok = ok&&m!==5&&(x||extras[7]!==1);
		var a = item(names[i],icons[i],ok ? key : '',1 - x,x,ok&&x===1,x===1 ? 'Вкл' : x===0 ? 'Выкл' : '–');
		if (!ok) a.opacity = 0.44;
		list.push(a);
	}
	return list;
}
function options(r) {
	var m = r[2],list = [];
	if (m < 0) return list;
	var add = function(n,key,title,icon,choices) {
		var x = r[n];
		if (x < 0) return;
		var next = choices ? (x + 1) % choices.length : 1 - x;
		if (n >= 12) next = x % 3 + 1;
		var label = choices ? choices[x] : (x ? 'Вкл' : 'Выкл');
		list.push(item(title,icon,key,next,x,x > 0&&n < 12,label));
	};
	if (m > 0) {
		list.push(item('Турбо','turbo','m',m===4 ? 1 : 4,m,m===4,m===4 ? 'Вкл' : 'Выкл'));
		add(8,'i','Ионизация','ions');
		add(9,'u','УФ','sun');
		list.push(item('Ночной','moon','m',m===3 ? 1 : 3,m,m===3));
		add(12,'n','Ночная скорость','moon',['','1','2','3']);
		add(13,'a','Объём притока','auto',['','1','2','3']);
		if (r[11]>=0) {
			var preview=songPreview(),song=preview>=0 ? preview : r[11]===1 ? 0 : r[11];
			list.push(item('Мелодия','music','l',nextSong(song),r[11],song>0,music[song]+(preview>=0 ? '…' : '')));
		}
		if (extras[2] >= 0) list.push(item('Автооткл. дисплея','display','d',1 - extras[2],extras[2],extras[2]===1));
	}
	for (var i = 0; i < 2; i++) {
		var v = extras[i],valid = v >= 0&&v <= 100;
		var enabled = writable&&m > 0&&valid&&v < 100&&extras[1-i] >= 0;
		list.push({ normal:false,filter:true,name:i ? 'Префильтр' : 'Фильтр',key:i ? 'P' : 'F',
			old:v,level:valid ? v : 0,mark:valid ? v + '%' : '–',opacity:enabled ? 1 : 0.32,
			enabled:enabled,ink:!valid ? gray : v <= 10 ? '#e64548' : v <= 25 ? amber : green });
	}
	if (m > 0||r[14]===1) list.push(item(m ? 'Выключить' : 'Включить','power','p',m ? 0 : 1,m ? 1 : 0,false));
	return list;
}
// The Android home screen and the Lite list use the same wire row.
function indicators(r,ac) {
	var mode=r[2],speed=r[3],b=r[7],symbols=[],direction='',icon='',j;
	if (mode<=0) return {fan:'',icon:'',direction:'',extra:symbols};
	if (ac) {
		icon=mode===5 ? 'wind' : acIcons[mode];
		if (b&3) symbols.push(['','swingH','swingV','swingBoth'][b&3]);
		for (j=0;j<acMarks.length;j++) if (b&(4<<j)) symbols.push(acMarks[j]);
	} else {
		var air=b ? 'recirc' : 'wind';
		if (mode===4) speed=9;
		icon=mode===1 ? (b<0 ? 'manual' : air) :
			mode===2 ? (b<0 ? 'autoOnly' : b ? 'auto' : 'autoWind') : mode===3 ? 'moon' : 'turbo';
		if (mode>2&&b>=0) direction=air;
		if (r[8]===1) symbols.push('ions');
		if (r[9]===1) symbols.push('sun');
		if (r[11]>1) symbols.push('music');
	}
	return {fan:ac&&speed===0 ? 'А' : speed>0&&speed<=(ac ? 3 : mode===4 ? 9 : 8) ? speed : '–',
		icon:icon,direction:direction,extra:symbols};
}
function caption(r) {
	if (!r||r[2] < 0) return 'Нет связи';
	if (!writable) return 'Только чтение';
	if (r.length < 9) {
		if (pendingChoice&&pendingChoice.d===r[0]) return acModes[pendingChoice.x] + '…';
		return r[2] ? acModes[r[2]] : 'Выкл · ' + acModes[r[5]];
	}
	if (pendingChoice&&pendingChoice.k!=='l'&&pendingChoice.d===r[0]) {
		return (pendingChoice.k==='f' ? flowNames[pendingChoice.x] : modes[pendingChoice.x]) + '…';
	}
	if (r[2]===1&&r[7] >= 0) return flowNames[flow(r)];
	if (r[2]===2&&r[7] >= 0) return 'Авто · ' + (r[7] ? 'рециркуляция' : 'с улицы');
	return modes[r[2]];
}

export default {
	data: {
		ac:false,breezer:true,heading:'',unitIcon:'',upperLabel:'',powerText:'',powerFill:'',speedFont:'72px',
		screen: 0,rooms: [],actions: [],room: '',roomSize: '28px',info:'',both:false,
		status: '',statusColor: gray,speed: '–',temperature: '–',target: '–',tempPage: 0,speedColor: green,tempColor: amber,
		ppm: '–',pm: '–',ppmColor: gray,pmColor: gray,overview: false,detail: false,ready: false,
		chartOps: { xAxis:{ min:0,max:12,axisTick:12,display:false },yAxis:{ min:0,max:100,display:false } },
		series: [],intakeBars: [],lastCO2: '–',lastInk: gray,lastIntake: '–',
		pmRows: [],lines: [],points: [],pmMax: '',chartTime: '',chartSource: '',hourLeft:'',hourMiddle:'',hourRight:'',
		showFlow: false,flowIcon: '',flowBorder: '',left: 0,right: 0,empty: '',resetName:''
	},
	onShow: function() { this.connect(); },
	onHide: function() { this.stop(); },
	onDestroy: function() { this.stop(); },
	stop: function() {
		clearTimeout(limit); clearTimeout(poll); clearTimeout(noteTimer);
		clearTimeout(choiceTimer); pendingChoice = null; reset = null; extras = []; menuKey = ''; switchList = false;
		this.clearCharts(); this.actions = []; this.rooms = [];
		selected = ''; cached = null; current = null; writable = false;
		rows = []; other = []; this.both = false; quiet = 0;
		online = false; ticket = ''; writing = false; draft = null; drag = null; this.stopTemps(); this.tempPage = 0; loadingHistory = false;
		link.stop();
	},
	category: function(ac) {
		this.ac = ac; this.breezer = !ac;
		this.heading = ac ? 'Сплиты' : 'Бризеры';
		this.unitIcon = art + (ac ? 'conditioner' : 'unit') + '.png';
		this.upperLabel = ac ? 'Приток °C' : 'PM2.5 · мкг/м³';
	},
	otherList: function() {
		if (!online||!this.both) return;
		if (writing||pendingChoice) { switchList = true; return; }
		var tmp = rows; rows = other; other = tmp;
		this.category(!this.ac); this.render();
		if (link.select) link.select(this.ac);
	},
	connect: function() {
		var self = this;
		this.stop();
		this.screen = 0;
		this.category(!!link.ac); this.info = '';
		limit = setTimeout(function() { self.fail('Нет связи'); },5000);
		link.start(function(raw) { self.receive(raw); },function() {
			if (online) return;
			online = true;
			self.ask({ op: 'get',j:1 });
		},function(msg) { self.fail(msg); });
	},
	fail: function(msg) {
		this.stop();
		this.screen = 0; this.info = msg;
	},
	ask: function(q) {
		var self = this;
		if (ticket||!online) return;
		clearTimeout(poll); clearTimeout(limit);
		serial = (serial + 1) % 1000;
		q.id = String(Date.now()) + String(serial);
		sendingSong = q.k==='l' ? q.x : -1;
		ticket = q.id; q.v = 1; writing = q.op==='set'; loadingHistory = q.op==='history';
		if (this.ac) q.a = 1;
		if (selected&&!loadingHistory) {
			q.u = selected;
			if (this.screen===3) q.f = 1;
		} else if (!loadingHistory) q.l = 1;
		if (writing&&q.d===selected) this.note('Отправка…',green,true);
		limit = setTimeout(function() {
			if (ticket===q.id) self.fail(q.op==='set' ? 'Нет подтверждения' : 'Проверьте телефон');
		},9500);
		if (q.l||q.a) q.b = 1;
		link.send(JSON.stringify(q),function() {
			if (ticket===q.id) self.fail('Проверьте телефон');
		});
	},
	schedule: function(revision,ms) {
		var self = this;
		clearTimeout(poll);
		poll = setTimeout(function() { self.ask({ op:'get',c:revision||0 }); },ms);
	},
	receive: function(raw) {
		var a,self = this;
		try { a = typeof raw==='string' ? JSON.parse(raw) : raw; } catch (ignore) { return; }
		if (!a||a.v!==1||!ticket||ticket!==a.id) return;
		if (loadingHistory) {
			if (a.z!==metric||!valid(a.a)||!valid(a.b)||(metric===7&&!valid(a.c))) return;
			clearTimeout(limit); ticket = ''; loadingHistory = false;
			if (this.screen===2) {
				this.plot(a);
				poll = setTimeout(function() { self.chart(metric,true); },300000);
			}
			return;
		}
		if (a.n&&!writing) {
			clearTimeout(limit); ticket = '';
			quiet = Math.min(quiet + 1,2);
			this.schedule(a.n,this.screen ? 2000 * (1 + quiet) : 10000);
			return;
		}
		if (a.o) {
			if (selected||!validRows(a.r,16)||!validRows(a.o,7)) return;
			var ac = a.o.length > 0&&(this.ac||!a.r.length);
			if (ac!==this.ac) this.category(ac);
			other = ac ? a.r : a.o;
			if (ac) a.r = a.o;
			this.both = !!(other.length&&a.r.length);
		} else if ((a.a===1)!==this.ac||!validRows(a.r,this.ac ? 7 : 16)) return;
		quiet = 0;
		var same = !writing&&!a.e&&this.screen===1&&current&&a.u===selected &&
			writable===(a.w===1)&&this.status===caption(current) &&
			a.r.length===1&&current.join('|')===a.r[0].join('|');
		clearTimeout(limit); clearTimeout(poll); clearTimeout(noteTimer);
		ticket = ''; writing = false; writable = a.w===1;
		if (a.u&&a.r.length===1&&a.r[0][0]===a.u) {
			if (entering&&a.u===selected&&current&&current[2]>=0&&!a.e&&(a.r[0][2]<0||(current[2]>0&&a.r[0][2]>0&&((current[3]>=0&&a.r[0][3]<0)||(current[4]>0&&a.r[0][4]<0))))) {
				entering = false; writable = false; this.schedule(0,900); return;
			}
			entering = false;
			if (Array.isArray(a.h)&&a.h.length===6&&a.u===selected&&!this.ac) {
				cached = a.h; until = Date.now() + 300000;
			}
			for (var j = 0; j < rows.length; j++) if (rows[j][0]===a.u) rows[j] = a.r[0];
			if (a.u===selected&&this.screen===3) extras = Array.isArray(a.f) ? a.f : [];
		} else rows = a.r;
		if (switchList&&!pendingChoice) {
			switchList = false;
			if (this.screen===0&&!a.e&&this.both) { this.otherList(); same = true; }
		}
		if (!same) this.render();
		if (a.e) this.note(errors[a.e]||'Нет ответа',amber,false);
		if (this.screen===2) { this.chart(metric,true); return; }
		var wait = this.screen ? 2000 : 5000;
		for (var k = 0; k < a.r.length; k++) if (a.r[k][2] < 0) wait = 1200;
		this.schedule(a.c,wait);
	},
	render: function() {
		current = find(selected);
		if (!current) {
			this.stopTemps(); this.tempPage = 0; this.screen = 0;
			var list = [];
			for (var i = 0; i < rows.length; i++) {
				var r = rows[i],mode = r[2],run = mode > 0;
				var state=indicators(r,this.ac),extra=state.extra,j;
				// 176px row minus the fan badge (32), mode (27) and divider (8).
				var size = Math.min(22,Math.floor(109 / (extra.length||1)) - 3) + 'px';
				for (j = 0; j < extra.length; j++) extra[j] = { src:art + extra[j] + '.png',size:size };
				var value = this.ac ? (r[4] > 0 ? r[4] + '°' : '–') : (r[15]!==-1000 ? Math.round(r[15] / 10) + '°' : '–');
				list.push({ name:r[1],size:roomFont(r[1],false),id:r[0],detail: mode < 0 ? 'Нет связи' : (this.ac ? acModes : modes)[mode],
					active:run,label:!run,showFan:run&&state.fan!=='–',fan:state.fan,
					symbol:run ? art+state.icon+'.png' : '',direction:state.direction ? art+state.direction+'.png' : '',showAir:!!state.direction,
					extra:extra,hasExtra:extra.length > 0,
					opacity:mode===0 ? 0.9 : 1,value:run ? value : '–' });
			}
			this.rooms = list;
			this.info = list.length ? '' : 'Добавьте устройство';
			return;
		}
		var c = current;
		if (!this.ac) {
			this.ppm = c[5] > 0&&c[2] >= 0 ? String(c[5]) : '–';
			this.pm = c[2] >= 0&&c[6] >= 0 ? String(c[6]) : '–';
			this.ppmColor = quality(0,c[2] >= 0 ? c[5] : -1);
			this.pmColor = quality(1,c[2] >= 0 ? c[6] : -1);
		}
		this.room = c[1]; this.roomSize = roomFont(c[1],true);
		this.status = caption(c); this.statusColor = writable&&c[2] > 0 ? green : gray;
		this.showFlow = this.ac ? c[2] >= 0 : c[2] > 0;
		var queued = pendingChoice&&pendingChoice.k!=='l'&&pendingChoice.d===selected;
		var icon = queued ? pendingChoice.x : flow(c);
		var glyph = flowIcons[icon];
		if (this.ac) {
			glyph = acIcons[queued ? pendingChoice.x : c[2] > 0 ? c[2] : c[5]];
			this.pm = formatTemp(c[6]); this.pmColor = c[6]===-1000 ? gray : '#f4f7ff';
			this.powerText = c[2] < 0 ? '–' : c[2] ? 'ON' : 'OFF';
			this.powerFill = c[2] > 0 ? '#103b3b' : '#202c3c';
		} else if (c[7] < 0) glyph = (queued ? pendingChoice.x : c[2])===1 ? 'fan' : 'autoOnly';
		else if (icon===0&&!c[7]) glyph = 'autoWind';
		this.flowIcon = art + glyph + '.png';
		this.flowBorder = queued ? green : writable ? '#27655f' : '#354251';
		if (this.screen===3) {
			if (this.ac&&extras[11] > 0) { this.status = 'Ошибка · ' + extras[11]; this.statusColor = '#e64548'; }
			var sig = [selected,writable,songPreview(),c[2],c.slice(8,15),extras].join('/');
			if (sig!==menuKey) { menuKey = sig; this.actions = this.ac ? acOptions(c[2]) : options(c); }
		}
		this.empty = this.actions.length ? '' : 'Нет данных';
		this.numbers(!this.ac&&c[2]===4 ? 9 : c[2] > 0||(this.ac&&c[2]===0) ? c[3] : -1);
	},
	numbers: function(s) {
		this.speed = s > 0 ? String(s) : this.ac&&s===0 ? 'Авто' : '–';
		this.speedFont = this.ac&&s===0 ? '46px' : '72px';
		if (this.ac) {
			var set = current[2] >= 0 ? current[4] : -1;
			this.target = set > 0 ? String(set) : '–'; this.tempPage = 1;
			this.left = s > 0 ? Math.round(s * 100 / 3) : 0;
			this.right = set > 0 ? Math.round((set - 16) * 100 / 16) : 0;
			this.speedColor = writable&&s >= 0 ? green : gray;
			return;
		}
		var measured = current[2] < 0 ? -1000 : current[15];
		var t = current[2]===4 ? 5 : current[2] > 0 ? current[4] : -1;
		this.temperature = formatTemp(measured);
		this.target = t > 0 ? String(t) : '–';
		this.left = s > 0 ? Math.round(Math.min(9,s) * 100 / 9) : 0;
		// Amber always tracks the target.
		this.right = t > 0 ? Math.max(0,Math.min(100,(t - 5) * 5)) : 0;
		this.speedColor = writable&&current[2] > 0&&s > 0 ? green : gray;
		this.tempColor = measured!==-1000 ? amber : gray;
		if (measured===-1000||t <= 0) {
			this.stopTemps(); this.tempPage = t > 0 ? 1 : 0;
		} else this.rotateTemps();
	},
	stopTemps: function() {
		clearTimeout(tempTimer); tempTimer = null;
	},
	rotateTemps: function() {
		if (!online||this.screen!==1||tempTimer||(draft&&draft.k==='t')) return;
		var self = this;
		tempTimer = setTimeout(function() {
			tempTimer = null;
			if (!online||self.screen!==1||!current||(draft&&draft.k==='t')) return;
			self.tempPage = 1 - self.tempPage;
			self.rotateTemps();
		},5000);
	},
	note: function(msg,color,keep) {
		var self = this;
		clearTimeout(noteTimer);
		this.status = msg; this.statusColor = color;
		if (!keep) noteTimer = setTimeout(function() {
			if (current&&!draft) { self.status = caption(current); self.statusColor = writable ? green : gray; }
		},2300);
	},
	refresh: function() {
		if (!online) this.connect();
		else if (!ticket&&!draft&&!pendingChoice) this.ask({ op:'get',j:2 });
	},
	open: function(id) {
		if (this.screen||!find(id)) return;
		selected = id; entering = true; extras = []; this.screen = 1; this.render();
		if (!pendingChoice&&!writing) { this.dropRead(); this.ask({ op:'get',j:1,h:this.ac ? 0 : 1 }); }
	},
	// Cancel reads only.
	dropRead: function() {
		if (writing) return;
		clearTimeout(limit); clearTimeout(poll);
		ticket = ''; loadingHistory = false;
	},
	clearCharts: function() {
		this.ready = false; this.pmRows = [];
		this.lines = []; this.points = []; this.series = []; this.intakeBars = [];
	},
	leaveChart: function(to) {
		this.dropRead(); this.clearCharts();
		if (to===3) extras = [];
		this.screen = to; this.render();
		if (!pendingChoice&&!writing) this.ask({ op:'get' });
	},
	back: function() {
		if (draft) return;
		if (songPreview()>=0) { clearTimeout(choiceTimer); pendingChoice=null; menuKey=''; }
		if (this.screen===4) { reset = null; this.screen = 3; this.ask({ op:'get' }); return; }
		if (this.screen===3) { if (this.ac) this.leaveChart(1); else this.chart(metric); return; }
		if (this.screen===2) { this.leaveChart(1); return; }
		if (this.screen===0) { if (this.ac&&this.both) this.otherList(); else app.terminate(); return; }
		this.screen = 0; selected = ''; cached = null; menuKey = ''; this.actions = []; this.render();
		if (!pendingChoice&&!writing) { this.dropRead(); this.ask({ op:'get' }); }
	},
	swipe: function(ev) {
		if (ev.direction==='right') this.back();
		else if (ev.direction==='left'&&this.screen===0&&!this.ac) this.otherList();
		else if (ev.direction==='left'&&this.screen===1) {
			if (this.ac) this.leaveChart(3); else this.chart(6);
		}
		else if (ev.direction==='left'&&this.screen===2) this.leaveChart(3);
		else if (this.screen===2&&(ev.direction==='up'||ev.direction==='down')) this.nextChart();
	},
	power: function() {
		if (!this.ac||this.screen!==1||!current||current[2] < 0||draft||writing) return;
		if (!writable) { this.note('Только чтение',amber); return; }
		if (pendingChoice&&(pendingChoice.d!==selected||pendingChoice.k==='l')) { this.note('Подождите',amber); return; }
		var preset = pendingChoice&&!current[2] ? pendingChoice.x : 0;
		clearTimeout(choiceTimer); pendingChoice = null;
		this.dropRead();
		this.ask({ op:'set',d:selected,k:preset ? 'A' : 'O',old:current[2],x:preset||(current[2] ? 0 : 1) });
	},
	cycle: function() {
		if (this.screen!==1||!current||!this.showFlow||draft||writing) return;
		if (!writable) { this.note('Только чтение',amber); return; }
		if (pendingChoice&&(pendingChoice.d!==selected||pendingChoice.k==='l')) { this.note('Подождите',amber); return; }
		var damper = current[7] >= 0;
		var initial = this.ac ? current[2]||current[5] : damper ? flow(current) : current[2];
		var shown = pendingChoice ? pendingChoice.x : initial;
		var next = this.ac ? acOrder[shown] : damper ? nextFlow(shown) : shown===2 ? 1 : 2;
		var off = this.ac&&current[2]===0;
		this.defer(next===initial&&!off ? null :
			{ op:'set',d:selected,k:this.ac ? (off ? 'A' : 'M') : damper ? 'f' : 'm',old:off ? 0 : initial,x:next });
	},
	melody: function() {
		if (this.ac||!current||current[2]<=0||current[11]<0||!writable||draft||writing) return;
		var preview=songPreview(),old=current[11];
		if (pendingChoice&&preview<0) return;
		var next=nextSong(preview<0 ? old : preview);
		this.defer(next===old ? null : {op:'set',d:selected,k:'l',old:old,x:next});
	},
	defer: function(change) {
		var self=this;
		this.dropRead(); clearTimeout(choiceTimer); clearTimeout(noteTimer);
		pendingChoice=change;
		this.render();
		if (!pendingChoice) {
			this.schedule(0,2500);
			return;
		}
		choiceTimer = setTimeout(function() {
			var q = pendingChoice;
			pendingChoice = null;
			if (q&&online&&writable&&find(q.d)) {
				self.dropRead(); self.ask(q);
			}
		},2000);
	},
	act: function(action) {
		if (!writable) { this.note('Только чтение',amber); return; }
		if (!action.key) {
			this.note(!(action.old >= 0) ? 'Нет данных' : current[2] ? 'Сначала выключите' : 'Включите питание',gray);
			return;
		}
		if (writing||!current||this.screen!==3) return;
		if (action.key==='l') { this.melody(); return; }
		if (action.old===action.value) return;
		if (pendingChoice) { this.note('Подождите',amber); return; }
		this.dropRead();
		this.ask({ op:'set',d:selected,k:action.key,old:action.old,x:action.value });
	},
	resetAsk: function(action) {
		if (!writable) { this.note('Только чтение',amber); return; }
		if (!action.enabled||this.screen!==3||writing||pendingChoice) return;
		this.dropRead();
		this.resetName = action.name + ' · ' + action.mark;
		reset = { op:'set',d:selected,k:action.key,old:action.old,x:100 };
		this.screen = 4;
	},
	resetYes: function() {
		if (!reset||this.screen!==4||reset.d!==selected||!writable) return;
		var q = reset;
		reset = null; this.screen = 3; this.ask(q);
	},
	airChart: function() { this.tapChart(6); },
	particleChart: function() { this.tapChart(7); },
	tapChart: function(index) {
		if (this.screen===1&&Date.now() - lastSwipe > 180) this.chart(index);
	},
	chart: function(index,refresh) {
		if (this.ac||writing||!current||draft) return;
		this.dropRead();
		metric = index;
		this.overview = index===6; this.detail = !this.overview;
		var stamp = Date.now();
		this.hourLeft = chartHour(stamp,24);
		this.hourMiddle = chartHour(stamp,12);
		this.hourRight = chartHour(stamp,0);
		this.chartSource = this.overview ? 'Воздух за 24 часа   ›' : 'Частицы · мкг/м³   ›';
		if (!refresh) {
			this.clearCharts(); this.chartTime = 'Обновление…';
			this.lastCO2 = '–'; this.lastIntake = '–'; this.lastInk = gray;
			this.pmMax = '';
		}
		this.stopTemps(); this.screen = 2;
		if (cached&&Date.now() < until) {
			var self = this;
			var read = function(i) {
				var h = String(cached[i]).split(',');
				if (h.length!==26) return null;
				for (var j=0;j<26;j++) h[j] = h[j]==='' ? -1000 : +h[j];
				var now=h.shift(), age=h.shift();
				// Reuse the last device report while the hourly history is cached.
				if (i<3&&current[2]>=0) {
					var live=current[i===0 ? 5 : i===1 ? 15 : 6];
					if (i===1 ? live!==-1000 : live>=(i===0 ? 1 : 0)) {
						now=i===1 ? Math.round(live/10) : live;
						age=0;
					}
				}
				if (age>=0&&age<60) h[23]=now;
				return {now:now,age:age,h:h,out:cached[5]};
			};
			var p = this.overview ? {a:read(0),b:read(1)} : {a:read(2),b:read(3),c:read(4)};
			if (!p.a||!p.b||(this.detail&&!p.c)) { cached=null; this.chart(index,true); return; }
			this.plot(p);
			poll = setTimeout(function() { self.chart(metric,true); },until - Date.now());
		} else {
			cached = null;
			this.ask({ op:'history',d:selected,z:index });
		}
	},
	nextChart: function() { this.chart(metric===6 ? 7 : 6); },
	plot: function(a) {
		if (!this.overview) { this.plotPM(a); return; }
		function bars(h,color,temp) {
			var min = 100000,max = -100000,i,v,datasets = [
				{ fillColor:color,data:[] },{ fillColor:color,data:[] }
			];
			for (i = 0; i < 24; i++) {
				v = h[i];
				if (v!==-1000) { min = Math.min(min,v); max = Math.max(max,v); }
			}
			// Keep at least a 3 °C range.
			var unit = a.z ? 10 : 1;
			var base = temp ? Math.min(min - unit / 2,max - 3 * unit) : 0;
			for (i = 0; i < 24; i++) {
				v = h[i];
				datasets[i % 2].data.push(v===-1000 ? 0 : Math.round(6 + 94 * (v - base) / Math.max(1,max - base)));
			}
			return datasets;
		}
		this.series = bars(a.a.h,green,false); this.intakeBars = bars(a.b.h,amber,true);
		this.lastCO2 = a.a.now > 0 ? String(a.a.now) : '–';
		this.lastInk = quality(0,a.a.now); this.lastIntake = a.b.now===-1000 ? '–' : String(a.z ? Math.round(a.b.now / 10) : a.b.now);
		var age = Math.max(a.a.age,a.b.age);
		this.chartTime = age < 0 ? 'Пока нет данных' : age < 5 ? 'Недавно' : ago(age) + ' назад';
		this.ready = true;
	},
	plotPM: function(a) {
		var channels = [a.a,a.b,a.c],colors = [green,'#79baff','#c398ff'];
		var legend = [],lines = [],dots = [],runs = {},max = 0,i,j,s;
		for (i = 0; i < 3; i++) {
			s = channels[i];
			legend.push({ name:i===2 ? 'PM10' : 'PM2.5',place:i ? 'Улица' : 'Дома',
				line:colors[i],value:s.now < 0 ? '–' : String(s.now),ink:quality(i===2 ? 10 : 1,s.now) });
			for (j = 0; j < 24; j++) max = Math.max(max,s.h[j]);
		}
		max = Math.max(5,Math.ceil(max / 5) * 5);
		// Match runs to preserve gaps. Isolated samples get dots.
		function span(start,data,ink) {
			var n = data.length - 1,key = start + '/' + n,x = 4 + start * 14;
			if (!n) {
				dots.push({ x:(x - 4) + 'px',y:(103 - data[0]) + 'px',ink:ink });
				return;
			}
			if (!runs[key]) {
				runs[key] = { x:x + 'px',width:(14 * n + 1) + 'px',sets:[],
					opts:{ xAxis:{ min:0,max:n,axisTick:1,display:false },
						yAxis:{ min:0,max:100,display:false },
						series:{ lineStyle:{ width:'4px',smooth:false },headPoint:{ display:false },
							topPoint:{ display:false },bottomPoint:{ display:false } } } };
				lines.push(runs[key]);
			}
			runs[key].sets.push({ strokeColor:ink,data:data,gradient:false });
		}
		for (i = 2; i >= 0; i--) {
			var values = channels[i].h,data = [];
			for (j = 0; j <= 24; j++) {
				if (j < 24&&values[j] >= 0) data.push(Math.round(100 * values[j] / max));
				else if (data.length) { span(j - data.length,data,colors[i]); data = []; }
			}
		}
		var outside = Math.max(a.b.age,a.c.age);
		this.chartTime = !a.b.out ? 'Улица отключена' : outside < 0 ? 'Нет данных с улицы' :
			(a.b.out===2 ? 'Станция · ' : 'Модель · ') + (outside < 5 ? 'недавно' : ago(outside) + ' назад');
		if (a.a.age >= 10) this.chartTime = 'Дома ' + ago(a.a.age) +
			(outside >= 0 ? ' · Улица ' + (outside < 5 ? '<5 мин' : ago(outside)) : ' назад');
		if (!lines.length&&!dots.length) this.chartTime = 'Пока нет данных';
		this.pmMax = String(max); this.pmRows = legend;
		this.lines = lines; this.points = dots; this.ready = true;
	},
	// Commit on touchend.
	begin: function(key,e) {
		if (this.screen!==1||writing||draft||typeof e.globalY!=='number') return;
		drag = { key:key,x:e.globalX,y:e.globalY,delta:0,axis:'' };
	},
	leftStart: function(e) { this.begin('s',e); },
	rightStart: function(e) { this.begin('t',e); },
	move: function(e) {
		if (!drag||typeof e.globalY!=='number') return;
		var dx = (e.globalX - drag.x)||0,dy = drag.y - e.globalY;
		if (!drag.axis&&Math.max(Math.abs(dx),Math.abs(dy)) >= 12)
			drag.axis = typeof e.steps==='number'||Math.abs(dx) <= Math.abs(dy) ? 'v' : 'h';
		if (drag.axis!=='v') return;
		var delta = typeof e.steps==='number' ? e.steps : Math.round(dy / (drag.key==='s' ? 34 : 18));
		if (delta===drag.delta) return;
		drag.delta = delta;
		this.adjust(drag.key,delta);
		if (!draft) return;
		if (drag.key==='s') {
			this.numbers(draft.x);
			if (!this.ac&&draft.x===9) this.note('Турбо',green,true);
			else if (!this.ac&&(current[2]===2||current[2]===3)&&current[7]>=0) {
				var manual = draft.x!==draft.old;
				this.flowIcon = art + (manual ? (current[7] ? 'recirc' : 'wind') : (current[7] ? 'auto' : 'autoWind')) + '.png';
				this.note(manual ? flowNames[2-current[7]] : caption(current),green,true);
			} else this.note('Скорость',green,true);
		} else {
			this.stopTemps(); this.target = String(draft.x); this.tempPage = 1;
			this.tempColor = amber; this.right = this.ac ? Math.round((draft.x - 16) * 100 / 16) : (draft.x - 5) * 5;
			this.note('Настройка',amber,true);
		}
	},
	finish: function(e) {
		if (!drag) return;
		if (typeof e.globalY==='number') this.move(e);
		var d = drag; drag = null; lastSwipe = Date.now();
		if (d.axis==='h') this.swipe({direction:e.globalX < d.x ? 'left' : 'right'});
		else if (draft) this.commit();
		else if (!d.axis&&d.y < 235) this.chart(d.key==='t' ? 7 : 6);
	},
	cancel: function() {
		drag = null;
		if (draft) { draft = null; this.render(); this.refresh(); }
	},
	leftSwipe: function(e) { this.gesture('s',e); },
	rightSwipe: function(e) { this.gesture('t',e); },
	gesture: function(key,e) {
		if (this.screen!==1) return;
		if (Date.now() - lastSwipe < 140) return;
		if (drag&&drag.axis==='v') return;
		drag = null; lastSwipe = Date.now();
		if (e.direction==='right'||e.direction==='left') { this.swipe(e); return; }
		if (e.direction!=='up'&&e.direction!=='down') return;
		if (!writable) this.note('Только чтение',amber);
		else this.note('Нужен жест перетаскивания',amber);
	},
	adjust: function(key,delta) {
		var c = current,fan = key==='s';
		if (!c||writing||(pendingChoice&&(pendingChoice.d!==selected||pendingChoice.k!=='A'))) return;
		if (!writable) { this.note('Только чтение',amber); return; }
		if (c[2] < 0||(!this.ac&&!c[2])) { this.note(c[2] < 0 ? 'Нет связи' : 'Включите бризер',amber); return; }
		if (!this.ac&&!fan&&c[2]===4) { this.note('Нагрев отключён',amber); return; }
		if (!this.ac&&fan&&(c[2]===2||c[2]===3)) {
			key = (c[2]===2 ? 'S' : 'N') + (c[7]<0 ? '?' : c[7]);
		}
		var old = !this.ac&&fan&&c[2]===4 ? 9 : c[fan ? 3 : 4];
		if (old < 0) { this.note('Нет данных',amber); return; }
		if (this.ac&&!c[2]) {
			// Merge the preview with the dial change,never start mid-drag.
			key = draft ? draft.k : key + (pendingChoice ? pendingChoice.x : c[5]);
			clearTimeout(choiceTimer); pendingChoice = null;
		}
		var x = this.ac ? Math.max(fan ? (c[2]===5||key==='s5' ? 1 : 0) : 16,Math.min(fan ? 3 : 32,old + delta)) : Math.max(fan ? 1 : 5,Math.min(fan ? 9 : 25,old + delta));
		this.dropRead();
		draft = { op:'set',d:selected,k:key,old:old,x:x };
	},
	commit: function() {
		var q = draft;
		draft = null;
		if (!this.ac&&q.k!=='t'&&q.x!==q.old) {
			if (q.x===9) q={op:'set',d:q.d,k:'m',x:4,old:current[2]};
		}
		if (q.x===q.old) this.render();
		this.ask(q.x===q.old ? { op:'get' } : q);
	}
};
