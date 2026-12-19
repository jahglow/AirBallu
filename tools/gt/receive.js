    receive: function(raw) {
        var a,self=this;
        try { a=typeof raw==='string' ? JSON.parse(raw) : raw; } catch (ignore) { return; }
        if (!active||!ticket||!a||a.v!==1||a.id!==ticket) return;
        logStage('reply');
        if (pageIndex===2 && loadingHistory) {
            if (a.z!==metric||!valid(a.a)||!valid(a.b)||(metric===7&&!valid(a.c))) return;
            clearTimeout(limit); ticket=''; loadingHistory=false;
            this.plot(a);
            poll=setTimeout(function(){ self.chart(metric,true); },300000);
            return;
        }
        if (a.n&&!writing) {
            clearTimeout(limit); ticket='';
            quiet=Math.min(quiet+1,2);
            this.schedule(a.n,pageIndex ? 2000*(1+quiet) : 10000);
            return;
        }
        if (!validRows(a.r,this.ac?7:16)||a.r.length!==1||a.r[0][0]!==selected||a.u!==selected||(a.a===1)!==this.ac) {
            if (a.e) this.fail(errors[a.e]||(ru?'Нет ответа':'No reply'));
            return;
        }
        rows=a.r;
        session.row=JSON.stringify(rows[0]);
        if (pageIndex===3) extras=Array.isArray(a.f)?a.f:[];
        if (pageIndex===2&&Array.isArray(a.h)&&a.h.length===6) {
            cached=a.h; until=Date.now()+300000;
        }
        if ((pageIndex===1||pageIndex===3)&&!this.ac) {
            trackTurbo(a); session.turbo=JSON.stringify(deadlines);
        }
        clearTimeout(limit); clearTimeout(poll); clearTimeout(noteTimer);
        ticket=''; quiet=0; writing=false; writable=a.w===1;
        this.updateView();
        if (pageIndex===2) { this.chart(metric); return; }
        if (a.e) this.note(errors[a.e]||(ru?'Нет ответа':'No reply'),amber,false);
        this.schedule(a.c,pageIndex ? 2000 : 5000);
    },
