    ask: function(q) {
        if (ticket || !online || q.op!=='get') return;
        clearTimeout(poll); clearTimeout(limit);
        var self=this, run=generation, attempts=0, failed=false;
        serial=(serial+1)%1000;
        q.id=String(Date.now())+String(serial);
        ticket=q.id; q.v=1; q.l=1; q.b=1;
        if (this.ac) q.a=1;
        function waiting() { return active && run===generation && ticket===q.id; }
        function send() {
            if (!waiting()) return;
            var attempt=++attempts;
            logStage('request '+attempt);
            link.send(JSON.stringify(q),function() {
                if (!waiting() || attempts!==attempt) return;
                if (attempt===1) {
                    failed=true;
                    clearTimeout(poll);
                    poll=setTimeout(send,1200);
                } else if (failed) self.fail(ru?'Запрос не отправлен':'Request not sent');
            });
        }
        limit=setTimeout(function() {
            if (!waiting()) return;
            logStage('timeout');
            self.fail(ru?'Нет ответа от AirBallu':'No AirBallu reply');
        },9500);
        poll=setTimeout(send,4500);
        send();
    },
    receive: function(raw) {
        var a;
        try { a=typeof raw==='string'?JSON.parse(raw):raw; } catch (ignore) { logStage('invalid json'); return; }
        if (!active||!ticket||!a||a.id!==ticket) return;
        logStage('reply');
        if (a.v!==1) { this.fail(ru?'Обновите AirBallu':'Update AirBallu'); return; }
        clearTimeout(limit); clearTimeout(poll); ticket='';
        if (a.n && this.revision===a.n) { this.schedule(a.n,10000); return; }
        if (a.o) {
            if (!validRows(a.r,16)||!validRows(a.o,7)) { this.fail(ru?'Ошибка списка':'Invalid device list'); return; }
            var ac=a.o.length>0&&(this.ac||!a.r.length);
            this.category(ac);
            other=ac ? a.r : a.o;
            if (ac) a.r=a.o;
            this.both=!!(other.length&&a.r.length);
        } else {
            if ((a.a===1)!==this.ac||!validRows(a.r,this.ac?7:16)) { this.fail(ru?'Ошибка списка':'Invalid device list'); return; }
            this.category(this.ac);
            other=[]; this.both=false;
        }
        rows=a.r;
        var labels=[[],[]], group, i, j;
        for (i=0;i<2;i++) {
            group=i===0?rows:other;
            for (j=0;j<group.length;j++) labels[i].push([group[j][0],group[j][1],-1]);
        }
        session.names=JSON.stringify(this.ac?[labels[1],labels[0]]:labels);
        logStage('list '+rows.length+' '+other.length);
        this.revision=a.c;
        this.updateView();
        this.schedule(a.c,5000);
    },
