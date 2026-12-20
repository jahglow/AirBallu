module.exports=function history(scale){
  const particles=`<div class="keys">
      <text class="indoor">{{p1}}</text>
      <text class="outside">{{p2}}</text>
      <text class="coarse">{{p3}}</text>
    </div>`;
  const panel=(id,tint,title,sub)=>`<stack class="panels" style="border-radius: {{flat?'0px':'${scale('233px')}'}}; background-color:${tint};" on:click="nextChart">
        <div class="cap"></div>
        <image class="wash" src="/common/demo/wash.png"></image>
        <chart class="${id==='particles'?'curve':'plot'}" type="${id==='particles'?'line':'bar'}" options="{{axes(${id==='particles'})}}" datasets="{{plot('${id}')}}"></chart>
        <text class="stat">${title}</text>
        <text class="plotSub">${sub}</text>
        <text class="hours">{{hours}}</text>
        ${id==='particles'?particles:`<text class="range">{{${id}Range}}</text>`}
      </stack>`;
  const html=`<stack class="panels">
    <swiper class="panels" if="{{revision !== 0 || screen === 2}}" vertical="true" index="{{chartIndex}}" loop="false" duration="210" on:change="chartChanged">
      ${panel('co2','var(--air-tint)','{{ppm}} ppm','CO2 · {{room}}')}
      ${panel('intake','var(--intake-tint)','{{lastIntake}} °C','{{caption3}}')}
      ${panel('particles','var(--particles-tint)','PM2.5 / PM10','{{chartSource}}')}
    </swiper>
    <image class="plotSide" style="opacity: {{hints ? 1 : 0}};" src="{{'/common/nav/'+navShape+'v3'+chartIndex+'.png'}}"></image>
  </stack>`;
  const css=scale(`
.plot { left:41px; top:144px; width:384px; height:150px; background-color:var(--transparent); }
.curve { left:41px; top:144px; width:400px; height:150px; background-color:var(--transparent); }
.cap { top:130px; left:12px; width:442px; height:198px; border-radius:48px; background-color:var(--chart-wash); }
.wash { width:500px; height:470px; object-fit:fill; }
.stat { width:340px; height:60px; top:28px; left:63px; font-size:42px; color:var(--white); text-align:center; }
.plotSub { width:340px; height:38px; top:88px; left:63px; font-size:25px; color:var(--chart-label); text-align:center; }
.hours { width:388px; height:36px; top:297px; left:39px; text-align:center; font-size:22px; color:var(--chart-time); }
.range { width:326px; height:58px; top:347px; left:70px; font-size:34px; color:var(--white); text-align:center; }
.keys { width:282px; height:76px; top:333px; left:92px; flex-direction:row; }
.indoor { width:94px; height:76px; font-size:22px; color:var(--accent); text-align:center; }
.outside { width:94px; height:76px; font-size:22px; color:var(--outdoor); text-align:center; }
.coarse { width:94px; height:76px; font-size:22px; color:var(--coarse); text-align:center; }
.plotSide { left:449px; top:199px; width:14px; height:68px; }
`);
  return {html,css};
};
