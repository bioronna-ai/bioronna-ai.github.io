(function(){
'use strict';
var reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
document.getElementById('yr').textContent=new Date().getFullYear();

/* nav background on scroll */
var nav=document.getElementById('nav');
function onScroll(){nav.classList.toggle('on',scrollY>40)}
addEventListener('scroll',onScroll,{passive:true});onScroll();

/* hero network */
(function(){
  var c=document.getElementById('net'),x=c.getContext('2d'),W,H,dpr,nodes=[],m={x:-999,y:-999},run=true,hub;
  function size(){
    dpr=Math.min(devicePixelRatio||1,2);W=c.clientWidth;H=c.clientHeight;
    c.width=W*dpr;c.height=H*dpr;x.setTransform(dpr,0,0,dpr,0,0);
    var n=Math.round(Math.min(90,W*H/14000));nodes=[];
    for(var i=0;i<n;i++)nodes.push({x:Math.random()*W,y:Math.random()*H,vx:(Math.random()-.5)*.35,vy:(Math.random()-.5)*.35,r:1.5+Math.random()*2});
    hub={x:W*(W>900?.74:.6),y:H*.44,vx:0,vy:0,r:9,hub:true};nodes.push(hub);
  }
  function draw(){
    x.clearRect(0,0,W,H);var D=150,i,j,a,b,d;
    for(i=0;i<nodes.length;i++){a=nodes[i];
      if(!reduce&&!a.hub){
        a.x+=a.vx;a.y+=a.vy;
        if(a.x<0||a.x>W)a.vx*=-1;if(a.y<0||a.y>H)a.vy*=-1;
        var dx=a.x-m.x,dy=a.y-m.y,dd=dx*dx+dy*dy;
        if(dd<14000){var f=(1-dd/14000)*.6;a.x+=dx*f*.05;a.y+=dy*f*.05}
      }
    }
    for(i=0;i<nodes.length;i++)for(j=i+1;j<nodes.length;j++){
      a=nodes[i];b=nodes[j];d=Math.hypot(a.x-b.x,a.y-b.y);
      var lim=(a.hub||b.hub)?D*1.7:D;
      if(d<lim){
        var al=(1-d/lim)*(a.hub||b.hub?.7:.3);
        x.strokeStyle=(a.hub||b.hub)?'rgba(240,124,94,'+al+')':'rgba(95,212,188,'+al+')';
        x.lineWidth=(a.hub||b.hub)?1.2:.8;x.beginPath();x.moveTo(a.x,a.y);x.lineTo(b.x,b.y);x.stroke();
      }
    }
    for(i=0;i<nodes.length;i++){a=nodes[i];
      x.fillStyle=a.hub?'#F07C5E':'#5FD4BC';x.globalAlpha=a.hub?1:.8;
      x.beginPath();x.arc(a.x,a.y,a.r,0,6.283);x.fill();
      if(a.hub){x.globalAlpha=.25;x.beginPath();x.arc(a.x,a.y,a.r+9+Math.sin(Date.now()/500)*3,0,6.283);x.fill()}
    }
    x.globalAlpha=1;
  }
  function loop(){if(run)draw();if(!reduce)requestAnimationFrame(loop)}
  size();loop();if(reduce)draw();
  addEventListener('resize',function(){size();if(reduce)draw()});
  c.parentNode.addEventListener('pointermove',function(e){var r=c.getBoundingClientRect();m.x=e.clientX-r.left;m.y=e.clientY-r.top;hub.x+=(m.x-hub.x)*.02});
  c.parentNode.addEventListener('pointerleave',function(){m.x=m.y=-999});
  new IntersectionObserver(function(e){run=e[0].isIntersecting}).observe(c);
})();

/* platform layers (accordion) */
(function(){
  var stack=document.getElementById('stack');
  function set(b,open){
    b.setAttribute('aria-expanded',open?'true':'false');
    document.getElementById(b.getAttribute('aria-controls')).hidden=!open;
  }
  stack.addEventListener('click',function(e){
    var b=e.target.closest('button');if(!b||!stack.contains(b))return;
    var open=b.getAttribute('aria-expanded')!=='true';
    stack.querySelectorAll('button').forEach(function(x){set(x,false)});
    set(b,open);
  });
  set(document.getElementById('t1'),true);
})();

/* harness demo */
(function(){
  var el=document.getElementById('typed'),txt=el.dataset.text,steps=[].slice.call(document.querySelectorAll('#steps li')),timers=[],started=false;
  function clear(){timers.forEach(clearTimeout);timers=[]}
  function play(){
    clear();el.textContent='';steps.forEach(function(s){s.classList.remove('on')});
    if(reduce){el.textContent=txt;steps.forEach(function(s){s.classList.add('on')});return}
    var i=0;(function type(){
      el.textContent=txt.slice(0,++i);
      if(i<txt.length)timers.push(setTimeout(type,22));
      else steps.forEach(function(s,k){timers.push(setTimeout(function(){s.classList.add('on')},500+k*900))});
    })();
  }
  new IntersectionObserver(function(e,o){if(e[0].isIntersecting&&!started){started=true;play();o.disconnect()}},{threshold:.35}).observe(document.getElementById('demo'));
  document.getElementById('replay').addEventListener('click',play);
})();

/* contact: POSTs to the AWS endpoint (see api/). Falls back to a mail draft if
   CONTACT_API is unset or the request fails. */
var CONTACT_API='https://zihiym2nv7.execute-api.us-east-1.amazonaws.com/contact';
var CONTACT_EMAIL='contact@bioronna.ai';
var form=document.getElementById('cform'),status=document.getElementById('cstatus'),loaded=performance.now();
document.querySelectorAll('.ways a').forEach(function(a){
  a.addEventListener('click',function(){form.way.value=a.dataset.way});
});
function val(n){return form.elements[n].value}
function mailto(){
  var body='Name: '+val('name')+'\nEmail: '+val('email')+'\nOrganization: '+val('org')+'\nInterest: '+val('way')+'\n\n'+val('msg');
  return 'mailto:'+CONTACT_EMAIL+'?subject='+encodeURIComponent('Bioronna inquiry: '+val('way'))+'&body='+encodeURIComponent(body);
}
function say(msg,err){status.textContent=msg;status.classList.toggle('err',!!err)}
form.addEventListener('submit',function(e){
  e.preventDefault();
  if(!CONTACT_API){location.href=mailto();return}
  var btn=form.querySelector('button[type=submit]');btn.disabled=true;say('Sending…');
  fetch(CONTACT_API,{
    method:'POST',
    headers:{'Content-Type':'text/plain'}, // simple request: no CORS preflight
    body:JSON.stringify({name:val('name'),email:val('email'),org:val('org'),way:val('way'),msg:val('msg'),
      website:val('website'),elapsed:Math.round(performance.now()-loaded)})
  }).then(function(r){
    return r.json().catch(function(){return {}}).then(function(j){
      if(r.ok){form.reset();say('Thanks, your message was sent. We’ll be in touch soon.');return}
      if(r.status===400&&j.error){say(j.error,true);return}
      throw new Error(r.status===429?'busy':'failed');
    });
  }).catch(function(){
    status.innerHTML='';status.classList.add('err');
    status.append('We couldn’t send that right now. ');
    var a=document.createElement('a');a.href=mailto();a.textContent='Send it by email instead';status.append(a,'.');
  }).finally(function(){btn.disabled=false});
});
})();
