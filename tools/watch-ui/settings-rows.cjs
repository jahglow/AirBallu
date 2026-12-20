module.exports=function settingsRows(ac){
  const opacity=ac?" opacity: {{field($item,menuRevision,'opacity')}};":'';
  const actions=`<list-item class="action" for="{{menuRows}}" style="background-color: {{field($item,menuRevision,'color')}};${opacity}" on:click="choose($item)">
                <image class="icon" src="{{command($item).icon}}"></image>
                <text class="actionName">{{command($item).name}}</text>
                <text class="mark">{{field($item,menuRevision,'mark')}}</text>
            </list-item>`;
  if(ac)return actions;
  return actions+`
            <list-item class="menuRow" for="{{filterRows}}">
              <div class="filterRow">
                <div class="life">
                    <div class="lifeTitle">
                        <text class="lifeName">{{command($item).name}}</text>
                        <text class="percent" style="color: {{field($item,menuRevision,'ink')}};">{{field($item,menuRevision,'mark')}}</text>
                    </div>
                    <progress class="remaining" type="horizontal" percent="{{field($item,menuRevision,'level')}}" style="color: {{field($item,menuRevision,'ink')}};"></progress>
                </div>
                <div class="reset" style="opacity: {{field($item,menuRevision,'opacity')}};" on:click="choose($item)">
                    <image class="resetIcon" src="/common/art/recirc.png"></image>
                </div>
              </div>
            </list-item>`;
};
