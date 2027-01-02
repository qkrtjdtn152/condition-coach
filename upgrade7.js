/* condition-coach upgrade 1-7 additive only; never writes morning records */
(function(){
'use strict';
if(window.__ccUpgrade7)return;
var KEY='cc_upgrade7_v1';
function store(){try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(e){return{}}}
function save(s){try{localStorage.setItem(KEY,JSON.stringify(s))}catch(e){}}
function today(){var d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function plusDays(n){var d=new Date();d.setDate(d.getDate()+n);return (d.getMonth()+1)+'/'+d.getDate()}
function db(){var out={records:[]};try{for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(k===KEY)continue;var v;try{v=JSON.parse(localStorage.getItem(k))}catch(e){continue}if(v&&Array.isArray(v.records)&&v.records.length>=out.records.length)out=v;if(v&&Array.isArray(v.predictions)&&!out.predictions)out.predictions=v.predictions;if(v&&Array.isArray(v.coachPlans)&&!out.coachPlans)out.coachPlans=v.coachPlans;if(v&&Array.isArray(v.painLogs)&&!out.painLogs)out.painLogs=v.painLogs}}catch(e){}return out}
function arr(x){return Array.isArray(x)?x:[]}
function num(x){var n=Number(x);return isFinite(n)?n:null}
function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')}
function isGK(){var p=(window.state&&window.state.profile)||db().profile||{};return /GK|goalkeeper/i.test(String(p.position||p.pos||''))||document.body.innerText.slice(0,4000).indexOf('골키퍼')>=0||document.body.innerText.slice(0,4000).indexOf('GK')>=0}
function morning(){var r=arr(db().records).filter(function(x){return x.checkType!=='evening'});r.sort(function(a,b){return String(a.date||'').localeCompare(String(b.date||''))});var t=r.filter(function(x){return x.date===today()});return{all:r,cur:t[t.length-1]||r[r.length-1]||null}}
function recentLoad(){var s=0,c=0;morning().all.slice(-7).forEach(function(r){var v=num(r.sessionLoad)||((num(r.rpe)||0)*(num(r.duration)||0));if(v){s+=v;c++}});return{sum:Math.round(s),days:c}}
function painInfo(){var logs=arr(db().painLogs);if(!logs.length)return{max:null,text:'통증 기록 없음(임의값 사용 금지)'};var last=logs[logs.length-1],vals=[],mx=null;Object.keys(last||{}).forEach(function(k){if(/knee|calf|ankle|hip|shoulder|wrist/i.test(k)){var v=num(last[k]);if(v!=null){vals.push(k+' '+v);mx=mx==null?v:Math.max(mx,v)}}});return{max:mx,text:vals.length?vals.join(', '):'최근 통증 기록 있음(수치 미확인)'}}
function lastPrediction(){var p=arr(db().predictions).filter(function(x){return x&&x.outcome});var l=p[p.length-1];if(!l)return null;var d=(num(l.outcome.actualRpe)!=null&&num(l.expectedRpe)!=null)?Math.round((l.outcome.actualRpe-l.expectedRpe)*10)/10:null;return{diff:d,readiness:num(l.outcome.nextMorningReadiness)}}
function exposure(){var s=store();return(s.exposure&&s.exposure.date===today())?s.exposure.value:''} var MATCH_BANDS=[['0분',0],['1~30분',15],['31~60분',45],['61~90분+',90]]; function matchHistory(){return arr(store().matchExposures).filter(function(x){return x&&x.date}).sort(function(a,b){return String(a.date).localeCompare(String(b.date))})} function matchToday(){var h=matchHistory().filter(function(x){return x.date===today()});return h[h.length-1]||null} function exposureModel(){var h=matchHistory();if(!h.length)return{cls:'기준선 만드는 중',line:'최근 노출: 기준선 만드는 중 · 경기 후 출전 시간을 한 번 눌러 기록하세요.',s7:0,s14:0,s28:0,count:0,spike:false,latest:null};var now=new Date(today()+'T00:00:00').getTime();function sum(days){var s=0;h.forEach(function(x){var t=new Date(x.date+'T00:00:00').getTime();if(now-t>=0&&now-t<days*864e5)s+=Number(x.mid)||0});return s}var s7=sum(7),s14=sum(14),s28=sum(28),latest=h[h.length-1];var prior28=s28-(Number(latest.mid)||0);var spike=(Number(latest.mid)||0)>=61&&prior28<=60&&h.length>=2;var in28=h.filter(function(x){var t=new Date(x.date+'T00:00:00').getTime();return now-t>=0&&now-t<28*864e5});var cls;if(s28<90&&in28.length>=3)cls='장기 저노출';else if(s7>=61||s14>=120)cls='고노출';else if(s7>=31||s14>=61)cls='중간 노출';else cls='저노출';var line=cls==='고노출'?'최근 노출: 고노출 · 회복 우선, 겹치는 고속·점프 자극은 빼기':cls==='중간 노출'?'최근 노출: 중간 노출 · 부족한 자극만 top-up':cls==='장기 저노출'?'최근 노출: 장기 저노출 · 2~3주 재적응 램프로 단계적 증가':'최근 노출: 저노출 · 경기 자극 부족해 top-up 후보';if(spike)line+=' · 최근 출전 급증 주의';return{cls:cls,line:line,s7:s7,s14:s14,s28:s28,count:h.length,spike:spike,latest:latest}} function isInseason(){try{if(typeof state!=='undefined'&&state&&state.seasonMode)return state.seasonMode==='inseason'}catch(e){}var d=db();if(d&&d.seasonMode)return d.seasonMode==='inseason';try{for(var i=0;i<localStorage.length;i++){var v=localStorage.getItem(localStorage.key(i))||'';var m=v.match(/"seasonMode"\s*:\s*"(\w+)"/);if(m)return m[1]==='inseason'}}catch(e){}return false}
function warmup(){var s=store();return(s.warmup&&s.warmup.date===today())?s.warmup.value:''}
function tests(){return arr(store().tests)}
function model(){var m=morning(),c=m.cur||{},load=recentLoad(),pain=painInfo(),pred=lastPrediction();
var sleep=num(c.sleep)!=null?num(c.sleep):num(c.sleepQuality),fat=num(c.freshness)!=null?6-num(c.freshness):num(c.fatigue),sore=num(c.muscle)!=null?6-num(c.muscle):num(c.soreness),stress=num(c.calm)!=null?6-num(c.calm):num(c.stress),score=num(c.readinessScore)!=null?num(c.readinessScore):num(c.score);
var sleepDebt=sleep==null?'기준선 만드는 중':(sleep<=2?'높음':sleep===3?'보통':'낮음');
var neural=(fat==null||stress==null)?'기준선 만드는 중':((fat>=4||stress>=4)?'높음':(fat===3||stress===3)?'보통':'낮음');
var tissue=(sore==null&&pain.max==null)?'기준선 만드는 중':(((sore||0)>=4||(pain.max||0)>=4)?'높음':((sore||0)===3||(pain.max||0)>=2)?'보통':'낮음');
var painSens=pain.max==null?'기준선 만드는 중':(pain.max>=4?'높음':pain.max>=2?'보통':'낮음');
var recovery=pred&&pred.readiness!=null?(pred.readiness>=75?'빠른 편':pred.readiness>=60?'보통':'느린 편'):'기준선 만드는 중';
var maturity=m.all.length>=14&&arr(db().predictions).length>=5?'충분':m.all.length>=5?'쌓이는 중':'기준선 만드는 중';
var axes=[['신경계 피로',neural],['조직 부담',tissue],['수면 부채',sleepDebt],['통증 민감도',painSens],['회복 속도',recovery],['데이터 성숙도',maturity]];
var dom='데이터 성숙도',line='상태 모델: 아직 기준선 만드는 중이라 기존 아침 점수와 RPE 상한을 우선합니다.';
if(sleepDebt==='높음'||(sleepDebt==='보통'&&neural!=='높음')){dom='수면 부채';line='상태 모델: 수면 부채가 커서 반응 과제보다 근력 질과 짧은 세트에 집중합니다.'}
else if(neural==='높음'){dom='신경계 피로';line='상태 모델: 신경계 피로가 높아 고속·반응 자극은 줄이고 기술 질을 우선합니다.'}
else if(tissue==='높음'||painSens==='높음'){dom='조직 부담';line='상태 모델: 조직 부담이 높아 점프·착지 볼륨을 줄이고 등척성·저충격 자극으로 바꿉니다.'}
else if(score!=null&&score>=85){dom='회복 속도';line='상태 모델: 회복 신호가 좋아 상한 안에서 파워 질을 노릴 수 있습니다.'}
else if(score!=null){dom='균형';line='상태 모델: 뚜렷한 제한 축이 없어 오늘은 부족한 능력을 채우는 날입니다.'}
return{axes:axes,dominant:dom,line:line,score:score,load:load,pain:pain,pred:pred,sleep:sleep}}
function decision(){var md=model(),exp=exposure();var dir=md.score==null?'유지':md.score<70?'내림':md.score>=85?'소폭 올림(상한 내)':'유지';
var em=isInseason()?exposureModel():{cls:'비시즌',s7:0,s14:0,s28:0,spike:false};if(em.cls==='고노출')dir='내림(회복 우선)';if(em&&em.cls==='저노출')dir='올림 후보(top-up)';if(em&&em.cls==='장기 저노출')dir='단계적 올림(재적응 램프)';if(em.spike)dir='내림(출전 급증 주의)';
var removed=md.dominant==='수면 부채'?'긴 반응·인지 과제':md.dominant==='신경계 피로'?'고속 반복 자극':md.dominant==='조직 부담'?'고충격 점프 볼륨':exp==='팀 훈련 강함'?'팀 훈련과 겹치는 스프린트·점프':exp==='이동 많음'?'긴 이동 뒤 고충격 자극':'없음';
if(em.cls==='고노출')removed='팀 훈련과 겹치는 고속주행·점프·감속';var reaction=md.pred?(md.pred.diff!=null?('지난 실제 RPE가 예상보다 '+(md.pred.diff>0?'+':'')+md.pred.diff+'라 볼륨을 '+(md.pred.diff>=1?'줄임':md.pred.diff<=-1?'조금 허용':'유지')):'지난 반응 기록 반영'):'지난 반응 기록이 아직 적어 기준선 만드는 중';
var next=(dir.indexOf('내림')===0||md.load.sum>1800)?plusDays(2):plusDays(1);
var log={date:today(),direction:dir,removed:removed,reaction:reaction,nextStrong:next,dominant:md.dominant,exposure:em.cls==='비시즌'?'비시즌':em.cls+' 7일 약 '+em.s7+'분/14일 약 '+em.s14+'분/28일 약 '+em.s28+'분'+(em.spike?' · 출전 급증':'')+(exp?' · '+exp:'')};
var s=store();s.decisions=arr(s.decisions).filter(function(x){return x.date!==today()});s.decisions.push(log);s.decisions=s.decisions.slice(-30);save(s);
log.line='결정 로그: 오늘 강도 '+dir+' · 뺀 자극 '+removed+' · 다음 강한 날 '+next;return log}
var GK_AB=[['측면 파워',/측면|bound|바운드|한발/i],['첫 스텝',/첫 스텝|first step|스텝|반응/i],['공중볼 점프',/점프|jump|공중볼/i],['착지',/착지|landing|감속/i],['손목/어깨 내성',/손목|어깨|wrist|shoulder|푸시/i]];
var FIELD_AB=[['스프린트',/스프린트|sprint|고속/i],['감속',/감속|착지/i],['반복 고강도',/반복|인터벌|고강도/i],['근력',/스쿼트|데드리프트|근력/i],['점프',/점프|jump|플라이오/i]];
function ability(){var list=isGK()?GK_AB:FIELD_AB,since=Date.now()-7*864e5,texts=[];arr(db().coachPlans).forEach(function(p){var t=Date.parse(p.date||p.createdAt||'');if(!t||t>=since)texts.push(JSON.stringify(p))});morning().all.slice(-7).forEach(function(r){texts.push(JSON.stringify(r))});var blob=texts.join(' ');return list.map(function(a){return{name:a[0],touched:a[1].test(blob)}})}
function abilityLine(){return '능력 지도('+(isGK()?'GK':'필드')+'): '+ability().map(function(a){return(a.touched?'●':'○')+a.name}).join(' · ')}
function promptBlock(kind){var md=model(),dc=decision(),exp=exposure(),wu=warmup(),ts=tests(),last=ts[ts.length-1];
var lines=['','[업그레이드 상태 모델·결정 로그 — 기존 아침 점수/RPE 상한을 바꾸지 말고 처방 조정 근거로만 사용]','상태 축: '+md.axes.map(function(a){return a[0]+'='+a[1]}).join(', '),'오늘 처방을 바꾼 축: '+md.dominant+' / '+md.line,'최근 7일 부하 합(기록 '+md.load.days+'일): '+md.load.sum,'통증: '+md.pain.text,(isInseason()?'팀 훈련·이동 노출(선택): '+(exp||'선택 없음'):'팀 훈련·이동 노출: 비시즌 제외')];var em=isInseason()?exposureModel():null;if(!em)lines.push('[비시즌 — 경기 출전 노출 판단 제외] 비시즌 처방은 4주 블록·앵커·자극 예산·상태 모델 중심으로 구성하고, 출전 시간·경기 노출로 강도를 정하지 마라. 기존 출전 히스토리가 있어도 반영하지 마라.');else lines.push('최근 경기 노출(출전 시간 구간 중간값 기준): 분류 '+em.cls+', 최근 7일 약 '+em.s7+'분, 14일 약 '+em.s14+'분, 28일 약 '+em.s28+'분, 기록 '+em.count+'건'+(em.latest?', 최근 경기 '+em.latest.date+' '+em.latest.band:'')+(em.spike?', 급격한 출전 증가(28일 흐름 대비 최근 고노출)':'')+'. 주전/비주전 고정 라벨 사용 금지.');
if(em&&em.cls==='고노출')lines.push('노출 규칙(고노출): MD+1 회복 우선, MD+2~3 짧고 질 높은 근력·파워 유지, 팀 훈련과 겹치는 고속주행·점프·감속 자극 제거.');if(em&&em.cls==='중간 노출')lines.push('노출 규칙(중간 노출): 부족한 자극만 top-up. '+(isGK()?'GK는 측면 파워·착지·손목/어깨 내성 중심.':'필드는 고속주행·스프린트·감속 중심.'));if(em&&em.cls==='저노출')lines.push('노출 규칙(저노출): MD+1 또는 MD+2에 더 분명한 top-up 세션 후보, 단 통증·아침 점수·다음 경기 간격을 함께 볼 것. '+(isGK()?'GK는 다이빙·측면 이동·공중볼·착지 노출 보충.':'필드는 고속주행·스프린트·감속 노출 보충.'));if(em&&em.cls==='장기 저노출')lines.push('노출 규칙(장기 저노출): 갑자기 주전급 부하로 올리지 말고 2~3주 재적응 램프로 고속주행·스프린트 노출을 단계적으로 올릴 것.');if(em&&em.spike)lines.push('노출 규칙(급증): 최근 출전 급증으로 조직 부담 주의, 볼륨 추가 금지.');

if(em&&exp==='팀 훈련 강함')lines.push('노출 규칙: 팀 훈련과 겹치는 자극은 빼고 부족한 근력·조직 내성만 채움.');
if(em&&exp==='이동 많음')lines.push('노출 규칙: 이동 피로 반영해 고충격 볼륨 축소, 수분·수면 행동 포함.');
lines.push('능력 지도 이번 주: '+abilityLine());
lines.push('월간 테스트(선택 입력): '+(last?JSON.stringify(last):'입력 없음 — 값을 만들지 말 것'));
lines.push('결정 로그: 강도 '+dc.direction+', 뺀 자극 '+dc.removed+', 지난 반응 반영: '+dc.reaction+', 다음 강한 날 '+dc.nextStrong);
if(wu)lines.push('워밍업 후 몸 상태: '+wu);
lines.push('실행 기준: 파워·점프는 속도·착지 품질이 떨어지면 중단. 부상 확률 숫자·카메라 분석·HRV 단독 취소 금지. 종목 교체 시 이유 명시.');
if(kind==='nutrition')lines.push('영양 실행: 단백질 끼니 분배, 카페인 컷오프, 수분·전해질, 훈련/경기일 식사 타임라인, 보충제 도핑 체크(제3자 인증·성분표), 수면 나쁜 날 낮잠·카페인·취침 전 행동을 짧게 행동 단위로. 체중 없으면 총량 지어내지 말고 음식 환산·비율로.');
return lines.join('\n')}
function shareText(){var md=model(),dc=decision(),rec=morning().all.slice(-7);var scores=rec.map(function(r){return(r.date||'')+' '+(r.readinessScore==null?(r.score==null?'-':r.score):r.readinessScore)}).join(', ');
return ['[코치·피지오 공유 리포트]','주간 부하(최근 7일 기록 합): '+md.load.sum+' (기록 '+md.load.days+'일)','아침 점수 흐름: '+(scores||'기록 없음'),'통증 흐름: '+md.pain.text,'처방-반응: '+(md.pred?('예상 대비 실제 RPE 차이 '+(md.pred.diff==null?'미확인':md.pred.diff)+', 다음날 준비도 '+(md.pred.readiness==null?'미확인':md.pred.readiness)):'기록 부족 — 기준선 만드는 중'),'상태 모델 핵심: '+md.line+' ('+md.axes.map(function(a){return a[0]+' '+a[1]}).join(', ')+')',abilityLine(),isInseason()?'최근 경기 노출: '+exposureModel().cls+' (7일 약 '+exposureModel().s7+'분/14일 약 '+exposureModel().s14+'분/28일 약 '+exposureModel().s28+'분)':'시즌 맥락: 비시즌 (4주 블록 중심)','결정 로그: 강도 '+dc.direction+' / 뺀 자극 '+dc.removed+' / 지난 반응: '+dc.reaction+' / 노출: '+dc.exposure,'다음 주 방향: 다음 강한 날 '+dc.nextStrong+', 부족한 능력(○ 표시) 우선, 겹치는 자극 제거'].join('\n')}
function panel(id,html){var d=document.createElement('div');d.id=id;d.setAttribute('style','margin:10px 0;padding:10px 12px;border:1px solid var(--border,#8884);border-radius:12px;background:var(--surface-sub,transparent);color:inherit;font-size:13px;line-height:1.55');d.innerHTML=html;return d}
function chip(label,active,fn){var b=document.createElement('button');b.type='button';b.textContent=label;b.setAttribute('style','margin:2px;padding:6px 10px;border-radius:999px;border:1px solid var(--border,#8886);background:'+(active?'var(--accent,#2563eb)':'transparent')+';color:'+(active?'#fff':'inherit')+';font-size:12px');b.onclick=fn;return b}
function findBtn(text){var bs=document.querySelectorAll('button');for(var i=0;i<bs.length;i++){if(bs[i].textContent.indexOf(text)>=0&&bs[i].offsetParent)return bs[i]}return null}
function findText(text){var els=document.querySelectorAll('h1,h2,h3,div,section');for(var i=0;i<els.length;i++){if(els[i].children.length<8&&els[i].textContent.indexOf(text)>=0&&els[i].offsetParent)return els[i]}return null}
function injectCoach(){if(document.getElementById('cc7-coach'))return;var btn=findBtn('오늘 세션 받기')||findBtn('세션 받기');if(!btn)return;var md=model(),dc=decision();
var inS=isInseason(),em=inS?exposureModel():null,mt=inS?matchToday():null;var p=panel('cc7-coach','<div>'+esc(md.line)+'</div>'+(em?'<div>'+esc(em.line)+'</div>':'')+'<div>'+esc(dc.line)+'</div><div>'+esc(abilityLine())+'</div>');if(inS){var ml=document.createElement('div');ml.textContent='최근 경기 출전 시간 (선택, 경기 후 한 번)';ml.setAttribute('style','margin-top:6px');p.appendChild(ml)}if(inS)MATCH_BANDS.forEach(function(b){p.appendChild(chip(b[0],!!mt&&mt.band===b[0],function(){var s=store();var h=arr(s.matchExposures).filter(function(x){return x.date!==today()});if(!(mt&&mt.band===b[0]))h.push({date:today(),band:b[0],mid:b[1]});s.matchExposures=h.slice(-60);save(s);var o=document.getElementById('cc7-coach');if(o)o.remove();injectCoach()}))});var lbl=document.createElement('div');lbl.textContent=inS?'오늘 팀 훈련·이동 (선택)':'';lbl.setAttribute('style','margin-top:6px');p.appendChild(lbl);
(inS?['팀 훈련 강함','이동 많음']:[]).forEach(function(v){p.appendChild(chip(v,exposure()===v,function(){var s=store();s.exposure=(exposure()===v)?null:{date:today(),value:v};save(s);var o=document.getElementById('cc7-coach');if(o)o.remove();injectCoach()}))});
btn.parentNode.insertBefore(p,btn)}
function injectGate(){if(document.getElementById('cc7-gate'))return;var anchor=findText('예상 RPE')||findText('운동 중 체크리스트')||findText('체크리스트');if(!anchor||!anchor.parentNode)return;var wu=warmup();
var msg=wu==='무거움'?'메인 강도를 낮추거나 마지막 세트를 빼세요. 종목 교체 이유: 속도·착지 품질 보호.':wu==='가벼움'?'계획 상한 안에서 질을 우선하세요. 볼륨을 늘리지는 마세요.':wu==='보통'?'계획대로 진행하세요.':'워밍업 후 한 번만 고르세요(선택).';
var p=panel('cc7-gate','<div><b>실행 코치</b> · 워밍업 후 몸 상태</div><div>'+esc(msg)+'</div><div>파워·점프는 속도·착지 품질이 떨어지면 중단하세요.</div>');
['가벼움','보통','무거움'].forEach(function(v){p.appendChild(chip(v,wu===v,function(){var s=store();s.warmup=(warmup()===v)?null:{date:today(),value:v};save(s);var o=document.getElementById('cc7-gate');if(o)o.remove();injectGate()}))});
anchor.parentNode.insertBefore(p,anchor.nextSibling)}
function injectRecords(){if(document.getElementById('cc7-records'))return;var anchor=findText('주간 리포트')||findText('최근 기록');if(!anchor||!anchor.parentNode)return;var ts=tests(),last=ts[ts.length-1];
var p=panel('cc7-records','<div>'+esc(abilityLine())+'</div><div style="margin-top:6px"><b>월간 테스트 (선택)</b> '+(last?('최근 '+esc(last.date)+' '+esc(JSON.stringify(last.values))):'아직 입력 없음 — 비워둬도 정상 동작합니다')+'</div>');
var fields=isGK()?['점프(cm)','측면 바운드(cm)','종아리 버티기(초)','손목/어깨 버티기(초)']:['점프(cm)','측면 바운드(cm)','종아리 버티기(초)','내전근 버티기(초)'],inputs=[];
fields.forEach(function(f){var i=document.createElement('input');i.type='number';i.placeholder=f;i.setAttribute('style','width:46%;margin:2px;padding:6px;border-radius:8px;border:1px solid var(--border,#8886);background:transparent;color:inherit');inputs.push([f,i]);p.appendChild(i)});
p.appendChild(chip('테스트 저장',false,function(){var vals={};inputs.forEach(function(x){if(x[1].value!=='')vals[x[0]]=Number(x[1].value)});if(!Object.keys(vals).length)return;var s=store();s.tests=arr(s.tests);s.tests.push({date:today(),values:vals});save(s);var o=document.getElementById('cc7-records');if(o)o.remove();injectRecords()}));
var sb=chip('코치·피지오 공유 복사',false,function(){if(navigator.clipboard)navigator.clipboard.writeText(shareText());sb.textContent='복사됨'});p.appendChild(sb);
anchor.parentNode.insertBefore(p,anchor.nextSibling)}
function injectNutrition(){if(document.getElementById('cc7-nutrition'))return;var anchor=findText('영양 코칭')||findText('오늘 식사');if(!anchor||!anchor.parentNode)return;var md=model(),exp=exposure(),bad=md.sleep!=null&&md.sleep<=3;
var day=(isInseason()&&matchToday()&&matchToday().mid>0)?'경기일':'훈련일';
var html='<div><b>영양·회복 실행</b> ('+day+' 기준)</div><div>타임라인: 운동 2~3시간 전 탄수+단백질 한 끼 → 30~60분 전 가벼운 탄수 → 운동 직후 단백질+탄수 → 취침 전 단백질 간식(선택)</div><div>단백질 분배: 끼니마다 손바닥 1.5~2개 분량(체중 없으면 총량 대신 비율), 3~4끼에 나눠서</div><div>카페인 컷오프: '+(bad?'오늘은 정오 이후 금지':'취침 8시간 전부터 금지')+'</div><div>수분·전해질: 운동 전 물 한 컵, 땀 많으면 전해질 음료, 운동 후 소변 색이 옅어질 때까지 나눠 마시기</div><div>보충제 도핑 체크: 제3자 인증(Informed Sport/NSF) 확인, 성분표에 금지·복합성분 없는지 확인 후에만 사용</div>'+(bad?'<div>수면 회복 액션: 낮잠 20분(15시 전), 오후 카페인 중단, 취침 1시간 전 화면·밝은 빛 줄이기</div>':'<div>회복 액션: 취침 시간 고정, 취침 1시간 전 화면 줄이기</div>');
anchor.parentNode.insertBefore(panel('cc7-nutrition',html),anchor.nextSibling)}
function injectAll(){try{injectCoach()}catch(e){}try{injectGate()}catch(e){}try{injectRecords()}catch(e){}try{injectNutrition()}catch(e){}}
function wrap(name,kind){var orig=window[name];if(typeof orig!=='function'||orig.__cc7)return;var fn=function(){var out=orig.apply(this,arguments);try{return String(out)+promptBlock(kind)}catch(e){return out}};fn.__cc7=true;window[name]=fn}
wrap('buildPhysicalPrompt','physical');wrap('buildNutritionPrompt','nutrition');
var ob=window.buildBriefingText;if(typeof ob==='function'&&!ob.__cc7){var bf=function(){var out=ob.apply(this,arguments);try{return String(out)+'\n\n'+shareText()}catch(e){return out}};bf.__cc7=true;window.buildBriefingText=bf}
window.__ccUpgrade7={model:model,exposureModel:exposureModel,decision:decision,ability:ability,shareText:shareText,promptBlock:promptBlock};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',injectAll);else injectAll();
})();

/* Session data sanitation: runs once on fetch response and stored data, never on DOM. */
;(function(){'use strict';
var NOTE=/예상 RPE|예상 근육통|이번 주 목표|오늘 역할|중단 신호|영양|수면|허용 범위|MD[+-]?\d|완전 회복|다음 강한 날/;
var DOSE=/^(?:각\s*)?\d[\d\s~\-–—×xX*·,./()]*(?:세트|회|걸음|초|분|미터|m|kg|바퀴|라운드|RPE|휴식)[\d\s~\-–—×xX*·,./()세트회걸음초분미터mkg바퀴라운드RPE휴식각양쪽좌우]*$/i;
function isDose(s){s=String(s||'').trim();return !!s&&DOSE.test(s)&&/(세트|×|x)/i.test(s)}
function parseDose(s){var m=String(s).match(/(\d+)\s*(?:세트|바퀴|라운드)/),r=String(s).match(/[×xX*]\s*(.+)$/);return{sets:m?m[1]:'',reps:r?r[1].trim():''}}
function cleanDose(s){return String(s||'').replace(/\d+\s*바퀴\s*[×xX*]\s*[\d~\-–—]+\s*분\s*·?\s*/g,'').replace(/(\d+)\s*바퀴(\s*[×xX*]\s*(?:각\s*)?\d+\s*(?:회|걸음|초))/g,'$1세트$2').trim()}
function ex(name,sets,reps,rpe,minutes,reason,cue){return{name:name,sets:sets,reps:reps,dose:sets+'세트×'+reps,rpe:rpe,minutes:minutes,reason:reason,point:cue,cue:cue}}
var MAIN=[ex('덤벨 루마니안 데드리프트(경량)','3','8회','6.5',12,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 덤벨을 다리에 붙인 채 등 각도를 유지해.'),ex('한발 힙힌지 리치','3','각 8회','6',10,'편측 힙힌지와 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 지지발 전체로 바닥을 눌러.')];
var AUX=[ex('카프 레이즈','3','12회','6',6,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'),ex('데드버그','2','각 8회','5',5,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 허리가 뜨지 않게 팔·다리를 뻗어.')];
var COOL=[ex('호흡·전신 이완','1','3분','2',3,'훈련 후 긴장을 낮추고 회복으로 전환하기 위해서야.','길게 내쉬며 어깨와 갈비뼈의 긴장을 풀어.')];
var MAP=[[/흉추|네발기기/,'흉추 회전을 열어 다이빙·공중볼 때 상체 회전 범위를 확보하기 위해서야.','골반은 고정하고 갈비뼈만 천천히 돌려.'],[/몬스터 워크/,'둔근을 깨워 측면 이동과 착지 때 무릎이 안으로 무너지지 않게 하기 위해서야.','발끝은 정면, 무릎은 발끝 방향을 유지하며 작게 이동해.'],[/루마니안|데드리프트|힙힌지/,'후면사슬 앵커 근력을 키워 점프·착지·첫 스텝의 힘 기반을 만들기 위해서야.','엉덩이를 뒤로 빼고 바를 다리에 붙인 채 등 각도를 유지해.'],[/스쿼트/,'하체 앵커 근력을 키워 점프와 방향 전환의 힘 기반을 만들기 위해서야.','발바닥 전체로 밀고 무릎은 발끝 방향으로 보내.'],[/런지|스플릿|한발|싱글/,'편측 근력과 골반 안정성을 키워 착지와 측면 이동을 버티기 위해서야.','골반 수평을 유지하고 앞발 전체로 바닥을 밀어.'],[/점프|바운드|홉|착지/,'파워와 착지 품질을 함께 키워 공중볼·다이빙 후 재출발을 빠르게 하기 위해서야.','높이보다 조용한 착지, 속도가 떨어지면 바로 멈춰.'],[/카프|종아리/,'종아리·아킬레스 조직 내성을 키워 반복 점프와 착지를 버티기 위해서야.','엄지발가락 쪽으로 끝까지 올라가 천천히 내려와.'],[/코펜하겐|내전근/,'내전근 내성을 키워 측면 이동과 감속 때 골반을 지키기 위해서야.','몸통 일직선을 유지하고 통증 없는 범위에서 버텨.'],[/플랭크|코어|데드버그/,'몸통 강성을 키워 다이빙·착지 때 힘이 새지 않게 하기 위해서야.','갈비뼈를 내리고 골반이 흔들리지 않게 버텨.'],[/푸시업|프레스|어깨|손목/,'상체 밀기 근력과 손목·어깨 내성을 키워 다이빙 착지를 버티기 위해서야.','손바닥 전체로 밀고 어깨가 귀에 붙지 않게 해.'],[/로우|풀업/,'등 근력을 키워 공중볼 경합과 상체 자세를 지키기 위해서야.','가슴을 열고 팔꿈치를 몸통 뒤로 보내.'],[/브릿지|힙쓰러스트/,'둔근 힘을 키워 점프와 가속의 추진력을 만들기 위해서야.','턱을 당기고 엉덩이로만 밀어 올려.']];
function cleanNote(s){return String(s||'').replace(/MD[+-]?\d+\s*(·|\([^)]*\))?/g,'').replace(/완전 회복/g,'비시즌 근력·파워 유지').replace(/예상 RPE\s*[0-4](?:\.\d)?/g,'예상 RPE 6.5~7.5').replace(/\s+/g,' ').trim()}
function sanitizeStructured(data){if(!data||!Array.isArray(data.blocks))return data;var seen={},notes=[];
data.blocks.forEach(function(b){var out=[];(b.exercises||[]).forEach(function(e){if(!e)return;var name=String(e.name||e.title||'').trim();if(NOTE.test(name)){notes.push(cleanNote(name));return}if(isDose(name)){var prev=out[out.length-1];if(prev){var p=parseDose(name);if(p.sets)prev.sets=p.sets;if(p.reps&&!/분/.test(p.reps))prev.reps=p.reps;prev.dose=cleanDose(name)}return}var key=name.replace(/\s+/g,'');if(!name||seen[key])return;seen[key]=1;e.name=name;if(e.dose)e.dose=cleanDose(e.dose);if(e.reps&&/분/.test(String(e.reps))&&!/^\d+분$/.test(String(e.reps).trim()))e.reps='';if(e.sets&&e.reps&&!e.dose)e.dose=e.sets+'세트×'+e.reps;out.push(e)});b.exercises=out;if(b.note&&NOTE.test(b.note)){notes.push(cleanNote(b.note));delete b.note}if(b.body&&NOTE.test(b.body)){notes.push(cleanNote(b.body));delete b.body}});
var warm=null,main=null,aux=null,cool=null;data.blocks.forEach(function(b){var t=String(b.title||b.name||b.type||'');if(/워밍업|준비/.test(t))warm=b;if(/메인/.test(t))main=b;if(/보조|액세서리/.test(t))aux=b;if(/마무리|정리|쿨/.test(t))cool=b});
if(main){var moved=main.exercises.filter(function(e){return /흉추|네발기기|몬스터 워크|캣카우|가동성|활성화|폼롤러|스트레칭/.test(e.name)});if(moved.length){main.exercises=main.exercises.filter(function(e){return moved.indexOf(e)<0});if(!warm){warm={title:'워밍업',exercises:[]};data.blocks.unshift(warm)}warm.exercises=warm.exercises.concat(moved)}}
if(!main){main={title:'메인운동',exercises:[]};data.blocks.splice(warm?1:0,0,main)}
if(!aux){aux={title:'보조·기능운동',exercises:[]};data.blocks.push(aux)}
if(!cool){cool={title:'마무리',exercises:[]};data.blocks.push(cool)}
var names={};data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(e){names[String(e.name||'').replace(/\s+/g,'')]=1})});
function fill(block,items,min){for(var i=0;i<items.length&&block.exercises.length<min;i++){if(!names[items[i].name.replace(/\s+/g,'')]){block.exercises.push(JSON.parse(JSON.stringify(items[i])));names[items[i].name.replace(/\s+/g,'')]=1}}}
fill(main,MAIN,2);fill(aux,AUX,2);fill(cool,COOL,1);
var seenR={},seenP={};data.blocks.forEach(function(b){(b.exercises||[]).forEach(function(e){var pair=null;for(var i=0;i<MAP.length;i++){if(MAP[i][0].test(e.name)){pair=MAP[i];break}}var r=String(e.reason||'').trim(),pt=String(e.point||e.cue||'').trim();if(!r||NOTE.test(r)||/무리 없이|몸 상태에 맞춰|움직임을 준비/.test(r)||seenR[r])r=pair?pair[1]:e.name+' 패턴을 오늘 부하에 맞게 다듬기 위해서야.';if(!pt||NOTE.test(pt)||/^(RPE\s*[\d.]+|소요시간\s*\d+분?|발밑)/.test(pt)||seenP[pt])pt=pair?pair[2]:'통증 없이 일정한 속도로, 자세가 무너지면 세트를 멈춰.';seenR[r]=1;seenP[pt]=1;e.reason=r;e.point=pt;e.cue=pt})});
var gn=(Array.isArray(data.guidanceNotes)?data.guidanceNotes:[]).concat(notes).map(cleanNote).filter(function(s){return s&&!/영양/.test(s)});
data.guidanceNotes=Array.from(new Set(gn)).slice(0,4);
if(data.expectedRpe!=null&&Number(data.expectedRpe)<5)data.expectedRpe=7;
if(data.summary)data.summary=cleanNote(data.summary);
if(data.title)data.title=cleanNote(data.title);
data.totalMinutes=data.blocks.reduce(function(a,b){return a+(b.exercises||[]).reduce(function(x,e){return x+(Number(e.minutes)||0)},0)},0);return data}
function cleanText(t){if(typeof t!=='string')return t;var lines=t.split('\n'),out=[],skip=false;lines.forEach(function(line){var s=line.trim();if(/^영양/.test(s)){skip=true;return}if(skip&&/^\[/.test(s))skip=false;if(skip)return;out.push(cleanNote(line))});return out.join('\n')}
function sanitizePayload(data){if(!data||typeof data!=='object')return data;if(data.structured)sanitizeStructured(data.structured);if(data.text)data.text=cleanText(data.text);if(data.reply)data.reply=cleanText(data.reply);return data}
var origFetch=window.fetch;
window.fetch=function(input,init){var url=typeof input==='string'?input:(input&&input.url)||'';var isCoach=url.indexOf('/api/coach')>=0;
if(isCoach&&init&&typeof init.body==='string'){try{var body=JSON.parse(init.body);if(body.prompt&&/비시즌/.test(body.prompt)){body.prompt+='\n[세션 구조 검수] 비시즌에는 MD 표현을 쓰지 마라. 메인운동 블록을 비우지 말고 앵커 근력·편측·후면사슬 종목을 넣어라. 코치 노트·영양 문장을 운동 블록에 넣지 마라. 아침 점수와 RPE 상한에 맞는 예상 RPE를 써라.';init=Object.assign({},init,{body:JSON.stringify(body)})}}catch(e){}}
return origFetch.call(this,input,init).then(function(res){if(!isCoach)return res;return res.clone().json().then(function(data){sanitizePayload(data);return new Response(JSON.stringify(data),{status:res.status,statusText:res.statusText,headers:{'Content-Type':'application/json'}})}).catch(function(){return res})})};
function sanitizeStored(){try{var changed=false;['sessions','coachPlans'].forEach(function(k){var arr=(typeof db!=='undefined'&&db&&Array.isArray(db[k]))?db[k]:[];arr.forEach(function(s){if(!s)return;var before=JSON.stringify(s);if(s.structured)sanitizeStructured(s.structured);if(s.text)s.text=cleanText(s.text);if(JSON.stringify(s)!==before)changed=true})});if(changed){if(typeof save==='function')save();if(typeof render==='function')render()}}catch(e){}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',sanitizeStored);else sanitizeStored();
window.__ccSanitizeSession=sanitizePayload;})();

;(function(){'use strict';if(window.__ccDeepClean)return;window.__ccDeepClean=1;
function cueFix(e){var c=String(e.cue||e.point||e.tip||'');c=c.replace(/\s*[.·]?\s*(소요시간\s*)?\d+(\.\d+)?\s*분\.?\s*$/,'').replace(/\s*[.·]?\s*RPE\s*[\d.]+\.?\s*$/i,'').trim();if(!c||/^(RPE|소요시간|\d)/i.test(c))c='천천히 통제하며 정확한 자세로 수행해.';if(e.cue!==undefined||e.point===undefined)e.cue=c;if(e.point!==undefined)e.point=c;if(e.tip!==undefined)e.tip=c;}
function clean(o,d){if(!o||typeof o!=='object'||d>9)return;if(Array.isArray(o)){o.forEach(function(x){clean(x,d+1)});return;}
if(o.name&&(o.sets!==undefined||o.reps!==undefined||o.dose!==undefined)){cueFix(o);if(!String(o.reps||'').trim())o.reps='8회';if(typeof o.dose==='string')o.dose=o.dose.replace(/바퀴/g,'세트').replace(/×\s*\d+(\.\d+)?\s*분/g,'×8회');if(typeof o.reason==='string'&&o.reason.indexOf('무리 없이 움직임을 준비')>=0)o.reason=o.name+'의 핵심 자극을 오늘 상한 안에서 정확히 채우기 위해 넣었어.';}
Object.keys(o).forEach(function(k){if(k==='records'||k==='painLogs'||k==='morning')return;clean(o[k],d+1)});}
function stored(){try{var changed=false;for(var i=0;i<localStorage.length;i++){var k=localStorage.key(i);if(!k||k==='cc_upgrade7_v1')continue;var raw=localStorage.getItem(k);if(!raw||raw.length<20)continue;var obj;try{obj=JSON.parse(raw)}catch(e){continue}if(!obj||typeof obj!=='object')continue;var before=JSON.stringify(obj);if(Array.isArray(obj.sessions))clean(obj.sessions,0);if(Array.isArray(obj.coachPlans))clean(obj.coachPlans,0);if(Array.isArray(obj)&&obj.length&&obj[0]&&(obj[0].structured||obj[0].blocks))clean(obj,0);var after=JSON.stringify(obj);if(after!==before){localStorage.setItem(k,after);changed=true;}}if(changed&&typeof window.render==='function')window.render();}catch(e){}}
var of=window.fetch;window.fetch=function(input,init){var url=typeof input==='string'?input:(input&&input.url)||'';return of.call(this,input,init).then(function(res){if(url.indexOf('/api/coach')<0)return res;return res.clone().json().then(function(data){clean(data,0);return new Response(JSON.stringify(data),{status:res.status,headers:{'Content-Type':'application/json'}})}).catch(function(){return res})});};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',stored);else stored();setTimeout(stored,1800);setTimeout(stored,4500);})();
