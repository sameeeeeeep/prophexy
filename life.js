/* Prophexy — your life, read.
   The people in your life (partner, family, boss, colleagues, friends) + your real chart
   (planets, houses, what is moving through each part of your life, their charts against yours)
   → a deep, area-by-area reading that names them, a set of things I think are true that you
   confirm or correct, and the dated turns coming up. All stored on this device. */
(function(){
  var PX=window.__PX, S=window.PXSky; if(!PX||!S)return;
  function guard(fn){ try{ fn(); }catch(e){ try{ console.warn('prophexy life:',e); }catch(_){} } }
  function $(i){return document.getElementById(i);}
  function esc(x){return String(x==null?'':x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
  var root=$('lifeRoot'); if(!root)return;
  var pid=PX.pid||'_';
  var person=null; try{ var ppl=JSON.parse(localStorage.getItem('prophexy.people'))||[]; person=ppl.find(function(p){return p.id===pid;})||null; }catch(e){}
  if(!person)return;
  var LK='prophexy.life::'+pid, RK='prophexy.lifeRead::'+pid, HK='prophexy.lifeHyp::'+pid;
  function load(k,d){ try{ var v=JSON.parse(localStorage.getItem(k)); return v==null?d:v; }catch(e){ return d; } }
  function save(k,v){ try{ localStorage.setItem(k,JSON.stringify(v)); }catch(e){} }
  var life=load(LK,null)||{love:'',work:'',workWhat:'',mind:'',people:[],facts:[]};
  life.people=life.people||[]; life.facts=life.facts||[];
  function first(n){ return String(n||'').trim().split(/\s+/)[0]||''; }
  function hashLife(){ var s=JSON.stringify([life.love,life.work,life.workWhat,life.mind,life.facts,life.people.map(function(p){return [p.name,p.role,p.dob,p.vibe,p.note,p.pr];})]);
    var h=0; for(var i=0;i<s.length;i++){ h=(h*31+s.charCodeAt(i))|0; } return String(h); }
  function real(v){ return v&&v!=='(skipped)'?v:''; }
  function hasLife(){ return !!(real(life.love)||real(life.work)||real(life.mind)||life.people.length); }

  /* ============ the chart ============ */
  var now=new Date(), MON=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
  var DAYN=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  function fmt(d){ return d.getDate()+' '+MON[d.getMonth()]; }
  var dp=String(person.dob||'1992-10-01').split('-').map(Number);
  var tm=String(person.tob||'12:00').split(':').map(Number), timeKnown=person.tmode==='exact';
  var tz=S.tzGuess(person.lat,person.lng);
  var birth=new Date(Date.UTC(dp[0],dp[1]-1,dp[2],Number.isFinite(tm[0])?tm[0]:12,Number.isFinite(tm[1])?tm[1]:0)-tz*3600000);
  var natal=S.positions(birth);
  var ascLon=(timeKnown&&person.lat!=null)?S.ascendant(birth,person.lat,person.lng):natal.Sun;
  var ascIdx=Math.floor(ascLon/30);
  function house(lon){ return ((Math.floor(S.rev(lon)/30)-ascIdx+12)%12)+1; }
  var HOUSE={1:'you and how you come across',2:'money and what you own',3:'siblings, messages and short trips',4:'home, family and your mother',5:'romance, fun and children',6:'daily work, colleagues and health',7:'your partner and one-to-one dealings',8:'shared money, debts and what you keep private',9:'travel, study, belief and your father',10:'career, reputation and the people above you',11:'friends, your circle and your gains',12:'rest, endings and what goes on behind the scenes'};
  var DOM={love:{h:[7,5],label:'Love'},family:{h:[4,3],label:'Family'},work:{h:[10,6],label:'Work'},friends:{h:[11],label:'Friends'},money:{h:[2,8],label:'Money'},you:{h:[1,12],label:'You'}};
  function domOf(h){ for(var k in DOM){ if(DOM[k].h.indexOf(h)>=0)return k; } return null; }
  var ORDER=['love','family','work','friends','money','you'];

  var sky=S.positions(now);
  var MOVERS=['Sun','Mercury','Venus','Mars','Jupiter','Saturn','Rahu','Ketu'];
  var STEP={Sun:1,Mercury:1,Venus:1,Mars:1,Jupiter:4,Saturn:6,Rahu:6,Ketu:6};
  var MAXD={Sun:40,Mercury:120,Venus:180,Mars:260,Jupiter:500,Saturn:1100,Rahu:700,Ketu:700};
  function signIdx(l){ return Math.floor(S.rev(l)/30); }
  function leaves(body){ var s0=signIdx(sky[body]); for(var t=STEP[body];t<=MAXD[body];t+=STEP[body]){
      var d=new Date(now.getTime()+t*86400000); if(signIdx(S.lonOf(body,d))!==s0)return d; } return null; }
  var transits=MOVERS.map(function(b){ var h=house(sky[b]); return {b:b,lon:sky[b],sign:S.sign(sky[b]),h:h,dom:domOf(h),rx:S.retro(b,now)&&b!=='Rahu'&&b!=='Ketu',until:leaves(b)}; });
  var moonH=house(sky.Moon);

  /* the moon through the week — which part of your life each day lands on */
  var week=[]; for(var i=0;i<8;i++){ var d=new Date(now.getTime()+i*86400000); d.setHours(12,0,0,0);
    var mh=house(S.lonOf('Moon',d)); week.push({d:d,h:mh,dom:domOf(mh)}); }

  /* the dated turns ahead: sign changes into a part of your life, retrogrades, new + full moons */
  var events=(function(){
    var out=[], prev=S.positions(now), prevRx={}; ['Mercury','Venus','Mars','Jupiter','Saturn'].forEach(function(b){ prevRx[b]=S.retro(b,now); });
    var prevEl=S.rev(prev.Moon-prev.Sun);
    for(var t=1;t<=90;t++){
      var d=new Date(now.getTime()+t*86400000), p=S.positions(d);
      ['Sun','Mercury','Venus','Mars','Jupiter','Saturn'].forEach(function(b){
        if(signIdx(p[b])!==signIdx(prev[b])){ var h=house(p[b]); out.push({d:d,k:'ingress',b:b,sign:S.sign(p[b]),h:h,dom:domOf(h)}); }
      });
      ['Mercury','Venus','Mars','Jupiter','Saturn'].forEach(function(b){ var rx=S.retro(b,d);
        if(rx!==prevRx[b]){ var h=house(p[b]); out.push({d:d,k:rx?'rx':'direct',b:b,sign:S.sign(p[b]),h:h,dom:domOf(h)}); prevRx[b]=rx; } });
      var el=S.rev(p.Moon-p.Sun);
      if(prevEl>300&&el<60){ var h1=house(p.Moon); out.push({d:d,k:'new',b:'Moon',sign:S.sign(p.Moon),h:h1,dom:domOf(h1)}); }
      if(prevEl<180&&el>=180){ var h2=house(p.Moon); out.push({d:d,k:'full',b:'Moon',sign:S.sign(p.Moon),h:h2,dom:domOf(h2)}); }
      prev=p; prevEl=el;
    }
    return out;
  })();

  /* ============ plain meaning ============ */
  var EFF={
    Sun:{love:['You want to be seen by them','Love takes more of your attention. You want to be noticed by the person you are with, or by someone new.'],family:['Home asks for you','Family and the house pull at your time. A parent or something at home needs you to show up.'],work:['Work puts you on show','People above you notice what you do. Good for being seen, bad for coasting.'],friends:['Your circle lights up','Friends want you around. Plans and invitations come in.'],money:['Money is on your mind','You look hard at what you earn and what you own.'],you:['A stretch about you','Your energy comes back. People notice you and you feel more like yourself.']},
    Mercury:{love:['A lot gets said between you','Messages and talks with a partner or someone you like pick up. Say it plainly and it lands.'],family:['Family talk picks up','Calls with family, news from a sibling, practical plans for home.'],work:['Meetings, emails, paperwork','Work runs on talk and admin. One conversation with a colleague or boss settles something.'],friends:['The group chat gets busy','Friends get in touch, plans get made, someone shares news.'],money:['Money talk and deals','Bills, negotiations and money conversations. Read the small print.'],you:['Your head is busy','Your mind runs fast. Good for deciding, bad for sleep.']},
    Venus:{love:['Love gets easier','Warmth comes back between you and a partner, or someone new shows interest.'],family:['Home feels softer','Family is kinder and easier. A good stretch to host or mend something.'],work:['Easier at work','Colleagues are friendlier and people help. A good window to ask for something.'],friends:['Good time with friends','A friend does something kind, and new people like you fast.'],money:['Money comes easier','Money comes in more easily, and you want to spend it on nice things.'],you:['You look and feel good','You are easier in yourself and people are drawn to you.']},
    Mars:{love:['Heat and friction','More passion and more arguments. Small things set you both off.'],family:['Short fuses at home','Tension with a parent or sibling, or a push to fix or move something at home.'],work:['A push-and-shove at work','You push hard and someone pushes back — a colleague competes or a boss leans on you. You get a lot done.'],friends:['Friction in the group','A friend annoys you or a plan turns into an argument.'],money:['Money goes out fast','Impulse buys, repairs, or a bold money move.'],you:['Energy runs high','You feel driven and impatient. Moving your body helps; rushing hurts.']},
    Jupiter:{love:['Love grows','A relationship deepens or someone who matters arrives. Commitments made now hold.'],family:['Home grows','The family gets closer or bigger — a move, a bigger home, good news in the family.'],work:['Work opens up','A better role, a bigger project, or a senior person who backs you.'],friends:['Your circle opens doors','Friends and contacts help you. Your network pays off.'],money:['Money has room to grow','Income and savings can grow. A good stretch to invest in yourself.'],you:['A lucky, confident stretch','You feel hopeful and people give you the benefit of the doubt.']},
    Saturn:{love:['Love gets serious','The relationship is tested. It commits and gets solid, or you face what isn’t working.'],family:['Weight at home','More duty at home — a parent who needs care, a family responsibility, a house that needs work.'],work:['Pressure at work','More responsibility and tougher people above you. You are being tested; steady work pays later.'],friends:['Fewer, truer friends','You find out who is really there. Some friends drift away.'],money:['Money needs discipline','Money feels tight or slow. Budgets and debts take over.'],you:['A heavy, serious stretch','You feel tired and older, and you get real about what matters.']},
    Rahu:{love:['Hungry for something new','A strong, unusual pull in love — someone unexpected, or restlessness with what you have.'],family:['Unsettled at home','Home feels unsettled — a sudden change, a move, or a family situation that is hard to read.'],work:['Ambition runs hot','Big ambition, sudden changes at work, and one or two people you can’t fully trust.'],friends:['New, unusual people','New people come into your circle. Big but mixed results.'],money:['Big money swings','Money comes fast and goes fast. Careful with quick-win offers.'],you:['Restless to change','You want to reinvent yourself and can’t sit still.']},
    Ketu:{love:['Pulling back from love','You feel detached from a relationship or from dating. Old patterns come back to be finished.'],family:['A little apart from family','You feel less attached to home and family than usual.'],work:['Unsure what work is for','Work feels less meaningful. You question why you do it.'],friends:['Stepping back from people','You want fewer people around. Some friendships fade quietly.'],money:['Loosening your grip on money','Unplanned costs, and caring less about money than usual.'],you:['Looking inward','You care less about image and more about what is real.']}
  };
  var QUIET={love:['Love runs on its own steam','Nothing big is moving in love right now. What you put in is what you get.'],family:['Home is steady','No big pressure at home right now.'],work:['Work is routine','Work runs on routine right now. No big turns.'],friends:['Friends are steady','Your circle is quiet and steady.'],money:['Money is steady','No big swings in money right now.'],you:['You are steady','You are on even ground.']};
  var MOONDAY={1:'Today is about you — your mood shows on your face.',2:'Today money and comfort are on your mind.',3:'Today is busy with messages, a sibling or errands.',4:'Today pulls you home — family comes first.',5:'Today is lighter — romance, fun, kids or play.',6:'Today is a get-things-done day with colleagues and chores.',7:'Today is about one other person — your partner or someone you deal with one-to-one.',8:'Today stirs up deeper feelings, shared money or something private.',9:'Today your mind goes far — travel, study, the bigger picture.',10:'Today work and reputation are in focus — people above you notice you.',11:'Today is about friends and your wider circle.',12:'Today is quiet and inward — rest, sleep, time alone.'};
  var BODYPLAIN={Sun:'the Sun',Moon:'the Moon',Mercury:'Mercury',Venus:'Venus',Mars:'Mars',Jupiter:'Jupiter',Saturn:'Saturn',Rahu:'Rahu (the moon’s north node)',Ketu:'Ketu (the moon’s south node)'};
  var RXPLAIN={Mercury:'old conversations come back, plans slip, messages get crossed',Venus:'an old flame or old feelings come back; hold off on big purchases',Mars:'anger turns inward and pushes stall',Jupiter:'growth slows so you can check it is the right growth',Saturn:'old duties come back to be finished'};
  function durTxt(t){ if(!t.until)return 'for a long while'; var days=Math.round((t.until-now)/86400000);
    return t.until.getFullYear()!==now.getFullYear()?('until '+MON[t.until.getMonth()]+' '+t.until.getFullYear()):('until '+fmt(t.until)); }

  /* ============ the people ============ */
  function red(n){ while(n>9&&n!==11&&n!==22){ n=String(n).split('').reduce(function(a,c){return a+ +c;},0);} return n; }
  var NW={1:'a beginning',2:'patience',3:'expression',4:'foundation',5:'change',6:'care',7:'the inner life',8:'power',9:'completion',11:'insight',22:'building big'};
  var ROLES=[['partner','Partner'],['mother','Mother'],['father','Father'],['sibling','Sibling'],['child','Child'],['relative','Relative'],['boss','Boss'],['colleague','Colleague'],['report','Reports to me'],['client','Client'],['friend','Friend'],['ex','Ex'],['other','Other']];
  function roleLabel(r){ for(var i=0;i<ROLES.length;i++)if(ROLES[i][0]===r)return ROLES[i][1]; return 'Other'; }
  var ROLEDOM={partner:'love',ex:'love',mother:'family',father:'family',sibling:'family',child:'family',relative:'family',boss:'work',colleague:'work',report:'work',client:'work',friend:'friends',other:'friends'};
  var VIBES=[['close','Close'],['good','Good'],['distant','Distant'],['tense','Tense'],['complicated','Complicated'],['new','New']];
  function asp(a,b){ var x=S.sep(a,b); if(x<8)return 'conj'; if(Math.abs(x-180)<8)return 'opp'; if(Math.abs(x-90)<7)return 'sq'; if(Math.abs(x-120)<7)return 'tri'; if(Math.abs(x-60)<5)return 'sex'; return ''; }
  function readPerson(p){
    var o={p:p,first:first(p.name)};
    if(!p.dob)return o;
    var q=p.dob.split('-').map(Number); if(!q[0]||!q[1]||!q[2])return o;
    var pos=S.positions(new Date(Date.UTC(q[0],q[1]-1,q[2],6,30)));
    o.sun=pos.Sun; o.sunSign=S.sign(pos.Sun); o.moonSign=S.sign(pos.Moon);
    o.pd=red(red(q[1])+red(q[2])+red(now.getFullYear())+red(now.getMonth()+1)+red(now.getDate()));
    var N=o.first, T=[];
    if(S.sign(sky.Moon)===o.sunSign)T.push({w:3,t:N+' is more emotional and more present than usual today, and what they say lands harder.',k:'The Moon is in their sign'});
    if(asp(sky.Mars,pos.Sun)==='conj'||asp(sky.Mars,pos.Sun)==='sq'||asp(sky.Mars,pos.Sun)==='opp')T.push({w:3,t:N+' has a shorter fuse right now.',k:'Mars is pressing on their Sun'});
    var sa=asp(sky.Saturn,pos.Sun); if(sa==='conj'||sa==='sq'||sa==='opp')T.push({w:4,t:N+' is going through a heavy, pressured stretch, and carrying more than they show.',k:'Saturn is on their Sun'});
    var ju=asp(sky.Jupiter,pos.Sun); if(ju==='conj'||ju==='tri')T.push({w:2,t:N+' is in a lucky, expanding stretch — more confident and more generous.',k:'Jupiter is backing their Sun'});
    if(S.sign(sky.Venus)===o.sunSign)T.push({w:2,t:N+' is warmer and easier to be around right now.',k:'Venus is in their sign'});
    T.push({w:1,t:'A day of '+(NW[o.pd]||'change')+' for '+N+'.',k:'A '+o.pd+' day on their numbers'});
    T.sort(function(a,b){return b.w-a.w;}); o.today=T;
    /* synastry: their Sun against your chart */
    var SY=[], MY={Sun:'your Sun',Moon:'your Moon',Venus:'your Venus',Mars:'your Mars',Saturn:'your Saturn',Jupiter:'your Jupiter',Mercury:'your Mercury'};
    var SYN={Sun:{conj:'you are alike — easy recognition, some ego clashes',opp:'you pull on each other — attraction and tug-of-war',sq:'you push each other — friction that gets things done',tri:'you get each other easily'},
      Moon:{conj:'they make you feel at home',opp:'you feel them in your gut — close, sometimes smothering',sq:'they unsettle your moods',tri:'they calm you'},
      Venus:{conj:'natural affection between you',opp:'attraction with a pull',sq:'you like each other but want different things',tri:'easy fondness'},
      Mars:{conj:'spark and friction — you fire each other up',opp:'you clash, and it can be charged',sq:'arguments come fast between you',tri:'you work well side by side'},
      Saturn:{conj:'duty and weight — they can make you feel judged, and the bond lasts',opp:'they feel like a test',sq:'they restrict you, or you feel held back by them',tri:'a steady, dependable bond'},
      Jupiter:{conj:'they are good luck for you',tri:'they help you grow',opp:'they promise more than they can give',sq:'they push you to overdo it'},
      Mercury:{conj:'you think alike and talk easily',sq:'you misread each other’s words',opp:'you argue ideas',tri:'easy talk'}};
    Object.keys(MY).forEach(function(k){ var a=asp(pos.Sun,natal[k]); if(a&&SYN[k][a])SY.push({k:k,a:a,t:SYN[k][a]}); });
    o.syn=SY; o.overlay=house(pos.Sun);
    return o;
  }
  var reads=life.people.map(readPerson);

  /* ============ things that are probably true (computed) ============ */
  var HYP={
    Saturn:{1:'You have been more tired and self-critical than usual, and people see you as more serious lately.',2:'Money has felt tight or slow to come in, and you are watching spending more closely than you like.',3:'Something with a sibling or a neighbour feels like an obligation right now.',4:'There is a weight at home — a parent’s health, a family duty, or a house problem you keep carrying.',5:'Romance or fun has felt dry, or something with a child is asking a lot of you.',6:'Your daily work is a grind and your body is keeping score — sleep, back or stomach.',7:'Your closest relationship is being tested: it is either getting more serious or showing its cracks.',8:'There is a debt, a shared-money issue or a private worry you have not told many people about.',9:'A plan to travel, study or move has been delayed, or a father figure is weighing on you.',10:'Someone senior at work is demanding more than usual, and you feel your effort isn’t fully seen yet.',11:'A friendship has cooled or a group you belong to feels like duty rather than fun.',12:'You have been sleeping badly or quietly ending something that no one else knows is ending.'},
    Jupiter:{1:'People have been more drawn to you lately, and you feel more confident than a year ago.',2:'Your income has room to grow this year, and a money opportunity is closer than you think.',3:'A sibling, a short course or a new way of communicating is opening something up for you.',4:'Home is growing — a move, a renovation, or the family getting closer.',5:'Romance, creativity or a child is bringing real joy right now.',6:'Work has more on the plate, but it is good work and your health can improve.',7:'A key relationship or partnership is growing — or someone important is about to arrive.',8:'Money from others — a partner, an investment, a loan or an inheritance — is part of the story this year.',9:'Travel, study or a teacher is pulling you somewhere bigger.',10:'Your career is on the rise — a bigger role or recognition is within reach this year.',11:'Friends and contacts are opening doors for you; one introduction matters.',12:'You are drawn to rest, retreat or something spiritual, and it helps.'},
    Rahu:{1:'You feel restless to change how you look or how you live.',2:'You want more money, fast, and are tempted by a quick-win idea.',3:'You are hungry to be heard — posting, writing, pitching more than before.',4:'Home feels unsettled, or you are thinking about moving.',5:'There is an unusual or secret pull in romance.',6:'Work is chaotic, and there is a rival or a difficult colleague.',7:'Someone unusual — different background, age or culture — is central in your love life or partnerships.',8:'Something hidden is surfacing — secrets, shared money or a sudden change.',9:'You are questioning what you were taught to believe.',10:'You are hungry for a big career jump and willing to take a risk for it.',11:'You are chasing a big goal and meeting new, ambitious people.',12:'You are drawn to far-off places or to spending time alone.'}
  };
  function computedHyps(){
    var out=[]; ['Saturn','Jupiter','Rahu'].forEach(function(b){ var t=transits.filter(function(x){return x.b===b;})[0]; if(t&&HYP[b][t.h])out.push({a:(DOM[t.dom]||{label:'Life'}).label,t:HYP[b][t.h]}); });
    var nh=house(natal.Saturn); if(HYP.Saturn[nh]&&!out.some(function(o){return o.t===HYP.Saturn[nh];}))out.push({a:(DOM[domOf(nh)]||{label:'Life'}).label,t:'All your life, '+HOUSE[nh]+' has been where you work hardest and trust least that it will come easily.'});
    var vs=S.sign(natal.Venus), EL={Aries:'fire',Leo:'fire',Sagittarius:'fire',Taurus:'earth',Virgo:'earth',Capricorn:'earth',Gemini:'air',Libra:'air',Aquarius:'air',Cancer:'water',Scorpio:'water',Pisces:'water'}[vs];
    var VL={fire:'In love you want chemistry and pursuit — when it gets too comfortable you get restless.',earth:'In love you show it through doing and providing, and you need someone reliable more than someone exciting.',air:'In love you need someone you can talk to for hours — without that, attraction fades fast.',water:'In love you feel everything deeply and take hurts to heart longer than you let on.'};
    out.push({a:'Love',t:VL[EL]});
    return out;
  }

  /* ============ context handed to every AI call ============ */
  function chartContext(){
    var L=[];
    L.push('HOUSES: '+(timeKnown?'from the rising sign ('+S.sign(ascLon)+' rising, birth time given)':'solar houses from the Sun sign (birth time unknown)')+'. Whole-sign.');
    L.push('NATAL: '+['Sun','Moon','Mercury','Venus','Mars','Jupiter','Saturn','Rahu'].map(function(b){ return b+' '+S.sign(natal[b])+' h'+house(natal[b])+((b==='Moon'&&!timeKnown)?' (approx)':''); }).join('; ')+'.');
    L.push('SKY NOW (through my houses): '+transits.map(function(t){ return t.b+' in '+t.sign+(t.rx?' retrograde':'')+' → my '+ord(t.h)+' ('+HOUSE[t.h]+') '+durTxt(t); }).join('; ')+'. Moon today in my '+moonH+'th ('+HOUSE[moonH]+').');
    L.push('MOON THIS WEEK: '+week.map(function(w){ return DAYN[w.d.getDay()]+' '+fmt(w.d)+' → '+ord(w.h)+' ('+(DOM[w.dom]?DOM[w.dom].label:HOUSE[w.h])+')'; }).join('; ')+'.');
    L.push('COMING UP: '+events.slice(0,14).map(function(e){ return fmt(e.d)+' '+evShort(e); }).join('; ')+'.');
    return L.join('\n');
  }
  function peopleContext(){
    var L=[];
    if(real(life.love))L.push('LOVE STATUS: '+life.love+'.');
    if(real(life.work)||life.workWhat)L.push('WORK: '+[real(life.work),life.workWhat].filter(Boolean).join(' — ')+'.');
    if(reads.length)L.push('MY PEOPLE:\n'+reads.map(function(r){ var p=r.p;
      return '- '+p.name+' ('+roleLabel(p.role).toLowerCase()+((p.pr||{mother:'she/her',father:'he/him'}[p.role])?(', '+(p.pr||{mother:'she/her',father:'he/him'}[p.role])):'')+(p.vibe?', things are '+p.vibe:'')+')'+(p.note?(' — "'+String(p.note).slice(0,160)+'"'):'')+
        (r.sunSign?(' · Sun '+r.sunSign+', Moon likely '+r.moonSign+'; their Sun falls in my '+ord(r.overlay)+' house; '+(r.syn.length?('with me: '+r.syn.map(function(s){return 'their Sun '+s.a+' my '+s.k+' ('+s.t+')';}).join(', ')):'no tight contacts with my chart')+'; today for them: '+r.today.slice(0,2).map(function(x){return x.k;}).join(', ')):' · birthday unknown');
    }).join('\n'));
    if(life.here&&life.here.place)L.push('I LIVE IN: '+life.here.place+' (born in '+(person.place||'?')+').');
    if(real(life.mind))L.push('ON MY MIND LATELY: "'+String(life.mind).slice(0,400)+'"');
    var yes=life.facts.filter(function(f){return f.v==='yes';}), part=life.facts.filter(function(f){return f.v==='partly';}), no=life.facts.filter(function(f){return f.v==='no';});
    if(yes.length)L.push('TRUE ABOUT ME (I confirmed): '+yes.slice(-10).map(function(f){return f.t;}).join(' | '));
    if(part.length)L.push('PARTLY TRUE: '+part.slice(-6).map(function(f){return f.t;}).join(' | '));
    if(no.length)L.push('NOT TRUE (I corrected you — do not repeat): '+no.slice(-8).map(function(f){return f.t;}).join(' | '));
    return L.join('\n');
  }
  /* sysPrompt() calls this, so every reading, answer and card draw knows your life */
  window.__lifeContext=function(){ var p=peopleContext(); return (p?('PRONOUNS: use he/she for one of my people only if listed below; otherwise their name or they/them — never guess from a name.\nMY LIFE (what I have told you):\n'+p+'\n'):'')+'MY CHART:\n'+chartContext(); };
  window.__lifeHas=hasLife;
  window.__lifePrompts=function(){ return {areas:areaPrompt(),hyp:hypPrompt()}; };

  function evShort(e){
    if(e.k==='ingress')return e.b+' enters '+e.sign+' (my '+ord(e.h)+')';
    if(e.k==='rx')return e.b+' turns retrograde in '+e.sign+' (my '+ord(e.h)+')';
    if(e.k==='direct')return e.b+' turns direct (my '+ord(e.h)+')';
    if(e.k==='new')return 'new moon in '+e.sign+' (my '+ord(e.h)+')';
    return 'full moon in '+e.sign+' (my '+ord(e.h)+')';
  }
  function evPlain(e){
    var area=e.dom?(DOM[e.dom].label.toLowerCase()):'', hp=HOUSE[e.h];
    if(e.k==='ingress'&&EFF[e.b]&&e.dom)return EFF[e.b][e.dom][1];
    if(e.k==='ingress')return 'The focus moves to '+hp+'.';
    if(e.k==='rx')return 'Things slow down around '+hp+': '+(RXPLAIN[e.b]||'old business comes back')+'.';
    if(e.k==='direct')return 'What stalled around '+hp+' starts moving again.';
    if(e.k==='new')return 'A fresh start around '+hp+' — a good week to begin something there.';
    return 'Something around '+hp+' comes to a head, and feelings run high.';
  }
  function evWhy(e){
    if(e.k==='ingress')return BODYPLAIN[e.b]+' moves into '+e.sign+', your '+ord(e.h)+' house';
    if(e.k==='rx')return BODYPLAIN[e.b]+' turns retrograde in your '+ord(e.h)+' house';
    if(e.k==='direct')return BODYPLAIN[e.b]+' turns direct in your '+ord(e.h)+' house';
    return (e.k==='new'?'New':'Full')+' moon in '+e.sign+', your '+ord(e.h)+' house';
  }
  function ord(n){ return n+(n===1?'st':n===2?'nd':n===3?'rd':'th'); }

  /* ============ computed reading, area by area ============ */
  function computedArea(dk){
    var hs=DOM[dk].h, act=transits.filter(function(t){ return hs.indexOf(t.h)>=0; });
    var W={Saturn:6,Rahu:5,Jupiter:5,Ketu:4,Mars:4,Venus:3,Sun:3,Mercury:2};
    act.sort(function(a,b){ return (W[b.b]||0)-(W[a.b]||0); });
    var top=act[0], e=top?EFF[top.b][dk]:QUIET[dk];
    var ppl=reads.filter(function(r){ return (ROLEDOM[r.p.role]||'friends')===dk; });
    var read=e[1];
    if(act[1])read+=' At the same time, '+EFF[act[1].b][dk][1].charAt(0).toLowerCase()+EFF[act[1].b][dk][1].slice(1);
    if(hs.indexOf(moonH)>=0)read+=' '+MOONDAY[moonH];
    var under=ppl.filter(function(r){return r.today;}).slice(0,2).map(function(r){ return r.today[0].w>=2?r.today[0].t:''; }).filter(Boolean).join(' ');
    var when=(function(){ for(var i=0;i<week.length;i++){ if(hs.indexOf(week[i].h)>=0)return i===0?'Today':(DAYN[week[i].d.getDay()]+', '+fmt(week[i].d)); } return ''; })();
    var why=act.map(function(t){ return BODYPLAIN[t.b]+' in your '+ord(t.h)+' house '+durTxt(t); }).join(' · ');
    return {k:dk,who:ppl.map(function(r){return r.first;}).join(', '),head:e[0],read:read,under:under,when:when,why:why};
  }

  /* ============ AI prompts ============ */
  function areaPrompt(){
    return 'Read my life right now, area by area, like a sharp astrologer who has known me for years. Use everything you know: the people I have named, how things are between us, what is on my mind, what I confirmed or corrected, my chart, what is moving through each house, each person’s own sky today and how their chart hits mine.\n'+
      'Be SPECIFIC to my life, not generic: name my people and say what happens with each of them — who reaches out, what gets said or left unsaid, what shifts, what they are going through right now. Where I have told you nothing about an area, read what the chart says is most likely going on there and state it plainly; I will correct you. Commit: no "may", "might", "could", "perhaps". Predict — say what WILL happen and what IS likely going on underneath. Name real timing: a part of today, or a named day this week from MOON THIS WEEK, or a date from COMING UP.\n'+
      'Pronouns: only use he/she for someone if MY PEOPLE lists their pronouns; for everyone else never he/she — use their name or they/them. Never guess from a name.\n'+
      'Plain everyday words, short sentences, like talking to a friend. No astrology words in HEAD/READ/UNDER/DO (the planets go only in WHY). No emojis, no advice-speak ("you should", "remember to").\n'+
      'Write exactly these six blocks in this order: LOVE, FAMILY, WORK, FRIENDS, MONEY, YOU. Each block:\n'+
      '## LOVE\nWHO: names involved, or —\nHEAD: the headline, at most 8 words\nREAD: 3–4 sentences — what happens in this part of my life today and this week, with names and moments\nUNDER: 1–2 sentences — what is really going on underneath: the unspoken dynamic, what someone wants but isn’t saying, the pattern\nWHEN: the key moment — a time today or a named day/date\nDO: one concrete move\nWHY: the chart behind it in one short line (planet, house, their transits)';
  }
  function hypPrompt(){
    return 'Cold-read my life. From my chart, what is moving through my houses, my people’s charts against mine, and everything I have told you, list 8 specific things that are very probably true in my life RIGHT NOW that I have not told you. Spread them across: my relationship or love life, my family (parents, siblings, home), my work (boss, colleagues, what I am building), my friends, my money, my body and my own head. Each one a concrete, checkable statement a good astrologer would say to my face — about situations and people, not personality clichés (good: "Someone at work who is senior to you takes more credit than they give."; bad: "You are a caring person."). Use my people’s names where it fits, and their pronouns only as given (otherwise name or they/them). Don’t repeat anything I already confirmed, and never repeat what I corrected.\n'+
      'Output ONLY 8 lines, each exactly: AREA | statement — AREA is one of Love, Family, Work, Friends, Money, You. No numbering, no extra text.';
  }

  /* ============ render ============ */
  var AREAKEY={LOVE:'love',FAMILY:'family',WORK:'work',FRIENDS:'friends',MONEY:'money',YOU:'you'};
  function parseAreas(txt){
    var out={}, blocks=String(txt||'').split(/^\s*#{1,3}\s*/m);
    blocks.forEach(function(b){ var m=b.match(/^([A-Z]+)\s*\n([\s\S]*)$/); if(!m)return; var k=AREAKEY[m[1].trim()]; if(!k)return;
      var o={k:k}; m[2].split('\n').forEach(function(line){ var mm=line.match(/^\s*(WHO|HEAD|READ|UNDER|WHEN|DO|WHY)\s*:\s*(.*)$/i);
        if(mm){ o._last=mm[1].toLowerCase(); o[o._last]=mm[2].trim(); } else if(o._last&&line.trim()){ o[o._last]+=' '+line.trim(); } });
      delete o._last; if(o.who==='—'||o.who==='-')o.who=''; if(o.when)o.when=fixWhen(o.when.replace(/\.$/,'')); out[k]=o; });
    return out;
  }
  /* models get weekdays wrong: when a date is given, its weekday is recomputed */
  function fixWhen(t){ var M=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
    var m=t.match(/(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]{3})[a-z]*/)||t.match(/([A-Za-z]{3})[a-z]*\s+(\d{1,2})/); if(!m)return t;
    var dd=+(isNaN(+m[1])?m[2]:m[1]), mi=M.indexOf((isNaN(+m[1])?m[1]:m[2]).toLowerCase()); if(mi<0)return t;
    var d=new Date(now.getFullYear(),mi,dd); if(d<now-60*864e5)d.setFullYear(d.getFullYear()+1);
    return t.replace(/\b(Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day\b/i,DAYN[d.getDay()]); }
  function areaHTML(a,badge){
    return '<article class="larea" data-k="'+a.k+'">'+
      '<div class="lahd"><span class="mono">'+DOM[a.k].label+(a.who?(' &middot; <b>'+esc(a.who)+'</b>'):'')+'</span>'+(badge?'<span class="lbadge mono">'+badge+'</span>':'')+'</div>'+
      '<h3 class="display">'+esc(a.head||'…')+'</h3>'+
      (a.read?'<p class="body">'+esc(a.read)+'</p>':'')+
      (a.under?'<p class="lunder"><span class="mono">Underneath</span>'+esc(a.under)+'</p>':'')+
      ((a.when||a['do'])?'<div class="lmove">'+(a.when?'<span class="lwhen">'+esc(a.when)+'</span>':'')+(a['do']?'<span class="ldo">'+esc(a['do'])+'</span>':'')+'</div>':'')+
      (a.why?'<p class="lwhy mono">'+esc(a.why)+'</p>':'')+
    '</article>';
  }
  function srcLabel(){ var m=PX.mode(); return m==='local'?'On your device':((m==='switchboard'||m==='phoneline')?'Your Claude':'Computed'); }

  function renderAll(){
    var h='';
    h+='<p class="body ltoday">'+esc(MOONDAY[moonH])+'</p>';
    if(!hasLife()){
      h+='<div class="lintro"><h3 class="display">Tell me who is in your life.</h3>'+
        '<p class="body">Your partner, your family, your boss, the people you work with, your friends. Name them and I’ll read them into every day.</p>'+
        '<button class="cbtn go" id="lifeStart" type="button">Tell me about your life</button></div>';
    } else {
      if(reads.length){
        h+='<div class="lsub"><span class="mono">Your people, today</span><button class="llink" id="lifeEdit2" type="button">Edit</button></div><div class="lpeople">'+reads.map(function(r){
          return '<div class="lp"><span class="nm">'+esc(r.p.name)+'</span><span class="mt mono">'+esc(roleLabel(r.p.role))+(r.sunSign?(' &middot; '+r.sunSign):'')+'</span>'+
            '<span class="tx">'+esc(r.today?r.today[0].t:(r.p.vibe?('Things are '+r.p.vibe+' between you.'):'Add their birthday and I’ll read their day too.'))+'</span>'+
            (r.syn&&r.syn.length?'<span class="sy">Between you: '+esc(r.syn[0].t)+'.</span>':'')+
            (r.today?'<span class="lk mono">'+esc(r.today[0].k)+(r.syn&&r.syn.length?(' · their Sun '+({conj:'on',opp:'opposite',sq:'square',tri:'trine',sex:'sextile'}[r.syn[0].a])+' your '+r.syn[0].k):'')+'</span>':'')+'</div>';
        }).join('')+'</div>';
      }
    }
    h+='<div id="lifeAreas" class="lareas"></div>';
    h+='<div class="lsub"><span class="mono">What I think is going on</span></div><p class="secsub lss">Tell me where I’m right. Every answer goes into the next reading.</p><div id="lifeHyp"></div>';
    h+='<div class="lsub"><span class="mono">Coming up in your life</span></div><div id="lifeEvents"></div>';
    h+='<a class="ldoor" href="vision-ritual.html"><span class="mono">The day it happens</span><span class="dt">Tell me what you want. I\u2019ll show you the day it lands \u2014 and help you drop what\u2019s in the way.</span><span class="go mono">Begin &rarr;</span></a>';
    h+='<div class="fieldrow"><button class="cbtn" id="lifeEdit" type="button">'+(hasLife()?'Edit who’s in your life':'Tell me about your life')+'</button></div>';
    h+='<div id="lifeEditor" hidden></div>';
    root.innerHTML=h;
    ['lifeStart','lifeEdit','lifeEdit2'].forEach(function(id){ var b=$(id); if(b)b.addEventListener('click',openEditor); });
    renderAreasComputed(); renderEvents(); renderHyps();
  }
  function renderAreasComputed(){
    var box=$('lifeAreas'); if(!box)return;
    var cached=load(RK,null);
    if(cached&&cached.day===PX.tk()&&cached.h===hashLife()&&cached.text){ paintAreas(parseAreas(cached.text),cached.src); return; }
    box.innerHTML=ORDER.map(function(k){ return areaHTML(computedArea(k),'Computed'); }).join('');
  }
  function paintAreas(parsed,src){
    var box=$('lifeAreas'); if(!box)return;
    box.innerHTML=ORDER.map(function(k){ var a=parsed[k]; if(!a||!a.head)return areaHTML(computedArea(k),'Computed'); return areaHTML(a,src||srcLabel()); }).join('');
  }
  function renderEvents(){
    var el=$('lifeEvents'); if(!el)return;
    var pick=events.filter(function(e){ return e.dom||e.k==='rx'; });
    var seen={}; pick=pick.filter(function(e){ var k=e.k+e.b+e.h; if(seen[k])return false; seen[k]=1; return true; }).slice(0,8);
    if(!pick.length){ el.innerHTML='<p class="secsub">No big turns in the next three months — a steady stretch.</p>'; return; }
    el.innerHTML=pick.map(function(e){ return '<div class="lev"><span class="ld mono">'+fmt(e.d)+'</span><span class="lt"><b>'+(e.dom?DOM[e.dom].label+'. ':'')+'</b>'+esc(evPlain(e))+'<span class="lw mono">'+esc(evWhy(e))+'</span></span></div>'; }).join('');
  }
  function hypRow(hh,i){
    var f=life.facts.filter(function(x){return x.t===hh.t;})[0], v=f?f.v:'';
    return '<div class="lhyp" data-i="'+i+'"><span class="la mono">'+esc(hh.a)+'</span><p>'+esc(hh.t)+'</p><div class="lans">'+
      [['yes','Right'],['partly','Partly'],['no','No']].map(function(o){ return '<button type="button" data-v="'+o[0]+'" class="'+(v===o[0]?'on':'')+'">'+o[1]+'</button>'; }).join('')+'</div></div>';
  }
  var hyps=null;
  function renderHyps(){
    var el=$('lifeHyp'); if(!el)return;
    var c=load(HK,null);
    hyps=(c&&c.items&&c.items.length)?c.items:computedHyps();
    el.innerHTML=hyps.map(hypRow).join('');
    el.querySelectorAll('.lhyp button').forEach(function(b){ b.addEventListener('click',function(){
      var row=b.closest('.lhyp'), hh=hyps[+row.dataset.i]; if(!hh)return;
      life.facts=life.facts.filter(function(x){return x.t!==hh.t;});
      life.facts.push({a:hh.a,t:hh.t,v:b.dataset.v,d:PX.tk()}); save(LK,life);
      row.querySelectorAll('button').forEach(function(o){ o.classList.toggle('on',o===b); });
      window.dispatchEvent(new CustomEvent('prophexy:assessment-changed',{detail:{a:hh.a,t:hh.t,v:b.dataset.v}}));
    }); });
  }

  /* ============ AI runs (lazy, cached per day / per change) ============ */
  var running={};
  async function runAreas(){
    if(running.a||!PX.aiReady())return; var c=load(RK,null); if(c&&c.day===PX.tk()&&c.h===hashLife()&&c.text)return;
    running.a=1; var box=$('lifeAreas'); if(!box){ running.a=0; return; }
    box.insertAdjacentHTML('afterbegin','<div class="lload">'+PX.eyeLoader('reading your life…')+'</div>');
    var acc='', src=srcLabel();
    try{
      for await (var d of PX.aiStream({system:PX.sysPrompt(),messages:[{role:'user',content:areaPrompt()}],maxTokens:1700})){
        if(d&&d.text){ acc+=d.text; var pz=parseAreas(acc); if(Object.keys(pz).length)paintAreas(pz,src); } }
      var parsed=parseAreas(acc);
      if(Object.keys(parsed).length>=3){ save(RK,{day:PX.tk(),h:hashLife(),text:acc,src:src}); paintAreas(parsed,src); }
      else renderAreasComputed();
    }catch(e){ renderAreasComputed(); }
    running.a=0;
  }
  function wk(){ var d=new Date(), j=new Date(d.getFullYear(),0,1); return d.getFullYear()+'-'+Math.ceil(((d-j)/86400000+j.getDay()+1)/7); }
  async function runHyps(force){
    if(running.h||!PX.aiReady())return; var c=load(HK,null);
    if(!force&&c&&c.h===hashLife()&&c.w===wk()&&c.items&&c.items.length)return;
    running.h=1; var el=$('lifeHyp'); if(el)el.insertAdjacentHTML('afterbegin','<div class="lload">'+PX.eyeLoader('looking closer…')+'</div>');
    var acc='';
    try{
      for await (var d of PX.aiStream({system:PX.sysPrompt(),messages:[{role:'user',content:hypPrompt()}],maxTokens:700})){ if(d&&d.text)acc+=d.text; }
      var items=acc.split('\n').map(function(l){ var m=l.replace(/^[\s\-*\d.]+/,'').match(/^(Love|Family|Work|Friends|Money|You)\s*[|:—-]\s*(.+)$/i);
        return m?{a:m[1].charAt(0).toUpperCase()+m[1].slice(1).toLowerCase(),t:m[2].trim()}:null; }).filter(Boolean).slice(0,8);
      if(items.length>=3)save(HK,{h:hashLife(),w:wk(),items:items});
    }catch(e){}
    running.h=0; renderHyps(); addMore();
  }
  function addMore(){ var el=$('lifeHyp'); if(!el||!PX.aiReady()||$('lifeMore'))return;
    el.insertAdjacentHTML('beforeend','<div class="fieldrow"><button class="cbtn" id="lifeMore" type="button">Read me closer</button></div>');
    $('lifeMore').addEventListener('click',function(){ runHyps(true); }); }
  function whenVisible(fn){
    var sec=$('s-life'); if(!sec||!('IntersectionObserver' in window)){ fn(); return; }
    var io=new IntersectionObserver(function(es){ if(es.some(function(e){return e.isIntersecting;})){ io.disconnect(); fn(); } },{rootMargin:'300px'}); io.observe(sec);
  }
  function kick(){ if(window.PX_GUIDED)return; runAreas().then(function(){ return runHyps(false); }).then(addMore); }
  /* the source connects after load — wait for it, then read once the section is near */
  (function wait(n){ if(PX.aiReady()){ whenVisible(kick); return; } if(n>40)return; setTimeout(function(){ wait(n+1); },750); })(0);

  /* ============ the editor ============ */
  var LOVES=['Single','Seeing someone','In a relationship','Engaged','Married','It’s complicated','Just ended'];
  var WORKS=['A job','My own business','Freelance','Studying','Between things','Not working'];
  function chipRow(id,opts,cur){ return '<div class="chips lchips" id="'+id+'">'+opts.map(function(o){ return '<button type="button" class="chip'+(o===cur?' on':'')+'" data-v="'+esc(o)+'">'+esc(o)+'</button>'; }).join('')+'</div>'; }
  var PRS=['she/her','he/him','they/them'];
  var draft=null;
  function openEditor(){
    draft=JSON.parse(JSON.stringify(life));
    var ed=$('lifeEditor'); ed.hidden=false; paintEditor(); ed.scrollIntoView({behavior:'smooth',block:'start'});
  }
  function personRow(p,i){
    return '<div class="lprow" data-i="'+i+'"><div class="lprh"><b>'+esc(p.name)+'</b><span class="mono">'+esc(roleLabel(p.role))+(p.vibe?(' &middot; '+esc(p.vibe)):'')+(p.dob?(' &middot; '+esc(p.dob)):'')+'</span><button type="button" class="llink" data-del="'+i+'">Remove</button></div>'+(p.note?'<p>'+esc(p.note)+'</p>':'')+'</div>';
  }
  function paintEditor(){
    var ed=$('lifeEditor');
    ed.innerHTML='<div class="led">'+
      '<div class="lsub"><span class="mono">Love</span></div>'+chipRow('edLove',LOVES,draft.love)+
      '<div class="lsub"><span class="mono">Work</span></div>'+chipRow('edWork',WORKS,draft.work)+
      '<input class="lin" id="edWorkWhat" placeholder="What do you do? e.g. product lead at a startup" value="'+esc(draft.workWhat||'')+'">'+
      '<div class="lsub"><span class="mono">The people in your life</span></div>'+
      '<div id="edPeople">'+draft.people.map(personRow).join('')+'</div>'+
      '<div class="ladd">'+
        '<input class="lin" id="edName" placeholder="Their name" autocomplete="off">'+
        chipRow('edRole',ROLES.map(function(r){return r[1];}),'')+
        '<span class="mono lfl">How is it between you?</span>'+chipRow('edVibe',VIBES.map(function(v){return v[1];}),'')+
        '<span class="mono lfl">They go by</span>'+chipRow('edPr',PRS,'')+
        '<div class="lrow2"><span><span class="mono lfl">Birthday, if you know it</span><input class="lin" id="edDob" type="date"></span></div>'+
        '<input class="lin" id="edNote" placeholder="Anything I should know? e.g. we argue about money; she just got promoted">'+
        '<div class="fieldrow"><button type="button" class="cbtn" id="edAdd">Add this person</button><span class="savednote" id="edAddNote"></span></div>'+
      '</div>'+
      '<div class="lsub"><span class="mono">What’s on your mind lately?</span></div>'+
      '<textarea id="edMind" placeholder="The thing you keep thinking about — a decision, a person, a worry, a hope.">'+esc(draft.mind||'')+'</textarea>'+
      '<div class="fieldrow"><button type="button" class="cbtn go" id="edSave">Read my life</button><button type="button" class="llink" id="edCancel">Cancel</button></div>'+
    '</div>';
    function single(id,cb){ var box=$(id); box.querySelectorAll('.chip').forEach(function(c){ c.addEventListener('click',function(){
      var was=c.classList.contains('on'); box.querySelectorAll('.chip').forEach(function(o){o.classList.remove('on');}); if(!was)c.classList.add('on'); cb&&cb(was?'':c.dataset.v); }); }); }
    single('edLove',function(v){ draft.love=v; }); single('edWork',function(v){ draft.work=v; });
    var role='',vibe='',pr=''; single('edRole',function(v){ role=v; }); single('edVibe',function(v){ vibe=v; }); single('edPr',function(v){ pr=v; });
    ed.querySelectorAll('[data-del]').forEach(function(b){ b.addEventListener('click',function(){ draft.people.splice(+b.dataset.del,1); keepText(); paintEditor(); }); });
    function keepText(){ draft.workWhat=$('edWorkWhat').value.trim(); draft.mind=$('edMind').value.trim(); }
    $('edAdd').addEventListener('click',function(){
      var nm=$('edName').value.trim(); if(!nm){ $('edAddNote').textContent='A name first.'; return; }
      var rk='other'; ROLES.forEach(function(r){ if(r[1]===role)rk=r[0]; });
      var vk=''; VIBES.forEach(function(v){ if(v[1]===vibe)vk=v[0]; });
      draft.people.push({name:nm,role:rk,vibe:vk,pr:pr,dob:$('edDob').value||'',note:$('edNote').value.trim()});
      if(rk==='partner'&&!draft.love)draft.love='In a relationship';
      keepText(); paintEditor(); $('edName').focus();
    });
    $('edCancel').addEventListener('click',function(){ ed.hidden=true; });
    $('edSave').addEventListener('click',function(){
      keepText();
      var pend=$('edName').value.trim(); if(pend){ $('edAdd').click(); }
      life=draft; save(LK,life);
      window.dispatchEvent(new CustomEvent('prophexy:life-changed'));
      reads=life.people.map(readPerson);
      renderAll();
      if(PX.aiReady()){ kick(); if(window.__readNow){ try{ localStorage.removeItem('prophexy.daily::'+pid); }catch(e){} window.__readNow(); } }
      var sec=$('s-life'); if(sec)sec.scrollIntoView({behavior:'smooth'});
    });
  }


  /* ============ the computed hero: today, from your chart and your people (not a number bucket) ============ */
  var HEADM={1:'A day that’s about you',2:'A day about money',3:'A day of messages and errands',4:'A day that pulls you home',5:'A lighter day, for fun and love',6:'A heads-down work day',7:'A day about one person',8:'A day of deep feelings',9:'A day your mind goes far',10:'A day work notices you',11:'A day for your people',12:'A quiet day, for rest'};
  var FORH={1:'Today is for you — how you feel, how you come across, what you want next.',2:'Today is for money and the things you own — what comes in, what goes out, what it is all worth to you.',3:'Today is for the small stuff that keeps life moving — replies, calls, errands, a sibling or a neighbour.',4:'Today is for home and family.',5:'Today is for the lighter side of life — romance, fun, play, anything you do just because you like it.',6:'Today is for getting through the list — work, chores, the people you work next to, your body.',7:'Today is for one other person — your partner, or someone you deal with face to face.',8:'Today is for what sits under the surface — deeper feelings, shared money, things you keep private.',9:'Today is for the bigger picture — a plan, a trip, something you want to learn or believe in.',10:'Today is for your work and how people above you see it.',11:'Today is for your people — friends, your circle, the groups you belong to.',12:'Today is for rest and letting things settle.'};
  var MOVEH={1:'Take one hour that is only yours, and decide one thing you want next.',2:'Look at the one number you have been avoiding.',3:'Reply to the message you keep leaving for later.',4:'Call home, just to check in.',5:'Do one thing today purely because it is fun.',6:'Finish the task that has sat longest on your list.',7:'Give one person your full attention for an hour.',8:'Say the true thing you have been keeping to yourself, to one person.',9:'Write down the bigger plan on one page.',10:'Send the piece of work you have been polishing too long.',11:'Message the friend you have not heard from.',12:'Go to bed an hour early.'};
  function moveFor(r,dk){ var N=r.first, role=r.p.role;
    if(role==='partner')return 'Give '+N+' one hour tonight with no phone between you.';
    if(role==='ex')return 'Leave the message to '+N+' in drafts. Look at it again tomorrow.';
    if(dk==='family')return 'Call '+N+' — not for anything, just to talk.';
    if(role==='boss')return 'Tell '+N+' plainly what you need from them this week.';
    if(dk==='work')return 'Settle one open thing with '+N+', in writing.';
    if(dk==='friends')return 'Message '+N+' first. Don’t wait for them.';
    return 'Make time for '+N+' today.'; }
  window.__lifeHero=function(){
    var dk=domOf(moonH), hl=HEADM[moonH], L=[FORH[moonH]];
    var inArea=reads.filter(function(r){ return (ROLEDOM[r.p.role]||'friends')===dk; });
    var loud=reads.filter(function(r){ return r.today&&r.today[0].w>=3; }).sort(function(a,b){return b.today[0].w-a.today[0].w;});
    var focus=inArea[0]||loud[0]||null;
    if(focus){ L.push(focus.today?focus.today[0].t.replace(/\.$/,'')+(focus.today[0].w>=2?', and you’ll feel it.':'.'):(focus.first+' is likely to be on your mind today.'));
      if(focus.p.vibe==='tense'||focus.p.vibe==='complicated')L.push('Things have been '+focus.p.vibe+' between you, so small things will land bigger than they are.'); }
    var slow=transits.filter(function(t){ return (t.b==='Saturn'||t.b==='Jupiter'||t.b==='Rahu')&&t.dom===dk; })[0];
    if(slow)L.push(EFF[slow.b][dk][1]);
    else if(loud[0]&&loud[0]!==focus)L.push(loud[0].today[0].t);
    var e0=events.filter(function(e){ return e.dom===dk&&(e.d-now)<21*86400000; })[0];
    if(e0){ var ep=evPlain(e0); L.push('Around '+fmt(e0.d)+', '+ep.charAt(0).toLowerCase()+ep.slice(1)); }
    var h=$('hl'), le=$('lede'), mv=$('move');
    if(h)h.textContent=hl; if(le)le.textContent=L.join(' ');
    if(mv)mv.textContent=focus?moveFor(focus,dk):MOVEH[moonH];
    return true;
  };
  (function(){ var d=load('prophexy.daily::'+pid,null); if(!(d&&d.day===PX.tk()&&d.src&&d.src!=='computed'))window.__lifeHero(); })();

  /* ============ check-in, journal, week — all read against your life ============ */
  function focusToday(){ var dk=domOf(moonH);
    var inArea=reads.filter(function(r){ return (ROLEDOM[r.p.role]||'friends')===dk; });
    var loud=reads.filter(function(r){ return r.today&&r.today[0].w>=3; });
    var hard=reads.filter(function(r){ return r.p.vibe==='tense'||r.p.vibe==='complicated'; });
    return {dk:dk, p:inArea[0]||loud[0]||hard[0]||null, hard:hard[0]||null}; }
  var MOODWHY={anxious:'the worry has a face',low:'you are running on less than you are giving',restless:'something wants to move and hasn’t been allowed to',angry:'a line got crossed and nobody has said so',flat:'you have been holding a lot steady for a while',overwhelmed:'too many people want a piece of you at once',good:'something is working and you can feel it'};
  guard(function(){
    var chips=$('moodChips'), out=$('moodTxt'); if(!chips||!out)return;
    chips.addEventListener('click',function(ev){
      var b=ev.target.closest('.chip'); if(!b)return; var m=b.textContent.trim();
      var f=focusToday(), base=out.textContent;
      var line=(MOODWHY[m]?('Today it’s likely because '+MOODWHY[m]+'. '):'')+
        (f.p?((f.p.today?f.p.today[0].t:(f.p.first+' is part of it.'))+' '):'')+base;
      out.textContent=line;
      if(!PX.aiReady())return;
      out.innerHTML=PX.eyeLoader('reading you…');
      (async function(){ var acc='';
        try{ for await (var d of PX.aiStream({system:PX.sysPrompt(),messages:[{role:'user',content:'I just checked in: I’m feeling '+m+' today. In 3 short sentences, tell me why — tie it to what is actually going on in my life right now (name the person or situation from what you know, and today’s sky), say it plainly like a friend who knows me. Then one small thing to do in the next hour. No astrology words, no "you should", no emojis.'}],maxTokens:220})){ if(d&&d.text){ acc+=d.text; out.textContent=acc; } }
          if(!acc.trim())out.textContent=line; }catch(e){ out.textContent=line; }
      })();
    });
  });
  guard(function(){
    var jp=$('jprompt'); if(!jp||!hasLife())return;
    var f=focusToday(), q='';
    if(f.hard){ var N=f.hard.first, r=f.hard.p.role;
      q=r==='partner'?'What do you actually want from '+N+' right now — not the argument, the thing under it?'
       :(ROLEDOM[r]==='work'?'If '+N+' could hear it without it becoming a fight, what would you tell them?'
       :(ROLEDOM[r]==='family'?'What have you never quite said to '+N+'?':'What happened between you and '+N+', really?')); }
    else if(life.mind){ q='About “'+String(life.mind).slice(0,80)+'” — what would you do if you knew it would work?'; }
    else if(f.p){ q='What does '+f.p.first+' need from you this week that they haven’t asked for?'; }
    if(q)jp.textContent=q;
  });
  guard(function(){
    var wn=$('weeknote'); if(!wn)return;
    var runs=[], cur=null;
    week.forEach(function(w,i){ if(i===0)return; var k=w.dom||'you';
      if(cur&&cur.k===k){ cur.to=w.d; } else { cur={k:k,from:w.d,to:w.d}; runs.push(cur); } });
    var SD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
    var txt=runs.map(function(r){ var ppl=reads.filter(function(x){ return (ROLEDOM[x.p.role]||'friends')===r.k; }).map(function(x){return x.first;}).slice(0,2);
      return SD[r.from.getDay()]+(r.to!==r.from?('–'+SD[r.to.getDay()]):'')+': '+DOM[r.k].label.toLowerCase()+(ppl.length?(' ('+ppl.join(', ')+')'):''); }).join(' · ');
    var p=document.createElement('p'); p.className='weeknote'; p.style.color='var(--ink)';
    p.textContent='Where your week lands — '+txt+'.'; wn.parentNode.insertBefore(p,wn.nextSibling);
  });

  /* ============ the Vedic chart, for real: sidereal Moon, nakshatra, lagna ============ */
  var AYAN=23.853+0.013969*(dp[0]-2000);
  function sid(l){ return S.rev(l-AYAN); }
  var NAK=[['Ashwini','quick to start and quick to heal — you move before others have decided'],['Bharani','you carry a lot and hold it steady, including other people’s weight'],['Krittika','sharp and honest — you cut through what is false'],['Rohini','you want beauty, comfort and to be adored, and you grow things that last'],['Mrigashira','always searching — curious, restless, looking for the next thing'],['Ardra','you feel storms fully and come out clearer after them'],['Punarvasu','you bounce back — whatever falls apart, you rebuild and come home'],['Pushya','you look after people; being needed matters to you'],['Ashlesha','you read people deeply and hold on tight to those you choose'],['Magha','you carry your family’s pride and want to be respected'],['Purva Phalguni','you love pleasure, rest and romance, and you are generous with it'],['Uttara Phalguni','loyal and dependable — you keep your promises to people'],['Hasta','clever with your hands and your words; you make things work'],['Chitra','you want to build something beautiful that people notice'],['Swati','independent — you need room to move and hate being boxed in'],['Vishakha','set on a goal and patient until you get there'],['Anuradha','devoted to your people; friendship runs deep for you'],['Jyeshtha','you are the one others lean on, and you feel that responsibility'],['Mula','you go to the root of things and are not afraid to tear down to rebuild'],['Purva Ashadha','you believe you will win, and that belief carries you'],['Uttara Ashadha','steady and principled — your wins come late and they last'],['Shravana','you listen closely and learn from everyone around you'],['Dhanishta','you have rhythm and drive, and success comes with it'],['Shatabhisha','private and a bit of a loner, a healer who keeps secrets well'],['Purva Bhadrapada','intense, with two sides — idealistic and fierce'],['Uttara Bhadrapada','deep and calm; you hold still in a crisis'],['Revati','gentle and kind, looking out for anyone who is lost']];
  var vMoon=sid(natal.Moon), vMoonSign=S.sign(vMoon), nak=NAK[Math.floor(vMoon/(360/27))];
  var vLagna=timeKnown?S.sign(sid(ascLon)):'', vSun=S.sign(sid(natal.Sun));
  var MOONSIGN={Aries:'you react fast and cool down fast',Taurus:'you need calm and comfort to feel safe',Gemini:'you talk your feelings through',Cancer:'you feel everything and protect your people',Leo:'you need to be seen and appreciated',Virgo:'you worry by fixing things',Libra:'you need peace with the people close to you',Scorpio:'you feel deeply and don’t forget',Sagittarius:'you need room and hope to feel okay',Capricorn:'you handle feelings by getting on with it',Aquarius:'you step back from feelings to understand them',Pisces:'you soak up the moods around you'};
  window.__vedicFacts=function(){ return 'My Vedic Moon is in '+vMoonSign+(timeKnown?'':' (approx, birth time unknown)')+', nakshatra '+nak[0]+'.'+(vLagna?' My Vedic rising sign (lagna) is '+vLagna+'.':''); };
  window.__vedicComputed=function(){
    var p=reads.filter(function(r){return r.p.role==='partner';})[0];
    return 'In the Vedic chart the Moon matters most, and yours sits in '+vMoonSign+', in the nakshatra called '+nak[0]+'. In plain words: '+nak[1]+'. When it comes to feelings, '+MOONSIGN[vMoonSign]+'.'+
      (p?(' With '+p.first+', that shows up as the need to feel it, not just hear it.'):'')+
      (vLagna?(' You rise in '+vLagna+' — that is how people meet you first.'):'');
  };
  (function(){ var el=$('vedicRead'), c=load('prophexy.vedic2::'+pid,null); if(el&&!(c&&c.day===PX.tk()&&c.text))el.textContent=window.__vedicComputed();
    var rows=$('vedicRows'); if(rows)rows.innerHTML=
      '<a class="brow"><span class="sig">Moon in <b>'+vMoonSign+'</b> · '+nak[0]+'</span><span class="meta mono">your nakshatra · the heart of a Vedic chart</span></a>'+
      '<a class="brow"><span class="sig">Sun in <b>'+vSun+'</b></span><span class="meta mono">vedic · fixed stars</span></a>'+
      (vLagna?'<a class="brow"><span class="sig">Rising in <b>'+vLagna+'</b></span><span class="meta mono">your lagna · from your birth time</span></a>':'<a class="brow"><span class="sig">Rising sign</span><span class="meta mono">add your birth time to see it</span></a>');
  })();

  /* ============ calibration that learns: ask what was off, keep it ============ */
  guard(function(){
    var yes=$('cyes'), no=$('cno'); if(!no)return;
    var box=document.createElement('div'); box.className='calfix'; box.hidden=true;
    box.innerHTML='<input class="lin" id="calTxt" placeholder=""><div class="fieldrow"><button class="cbtn" id="calSave" type="button">Tell me</button><span class="savednote" id="calNote"></span></div>';
    no.parentNode.parentNode.insertBefore(box,no.parentNode.nextSibling);
    var kind='no';
    function open(k){ kind=k; box.hidden=false; $('calTxt').placeholder=k==='no'?'What did I get wrong? e.g. it’s not work that’s heavy, it’s family':'What did I get right?'; $('calTxt').focus(); }
    no.addEventListener('click',function(){ open('no'); }); if(yes)yes.addEventListener('click',function(){ open('yes'); });
    $('calSave').addEventListener('click',function(){ var t=$('calTxt').value.trim(); if(!t)return;
      life.facts.push({a:'Reading',t:(kind==='no'?'Wrong about my day ('+PX.tk()+'): ':'Right about my day ('+PX.tk()+'): ')+t,v:kind,d:PX.tk()}); save(LK,life);
      $('calTxt').value=''; $('calNote').textContent='Kept. The next reading knows.'; });
  });

  /* ============ the Chinese chart: day master (BaZi), this year, your people's animals ============ */
  var ANI=['Rat','Ox','Tiger','Rabbit','Dragon','Snake','Horse','Goat','Monkey','Rooster','Dog','Pig'];
  function cyear(y,m,d){ return y-((m<2||(m===2&&d<4))?1:0); }
  function animalOf(y,m,d){ return ANI[((cyear(y,m,d)-4)%12+12)%12]; }
  var STEM=[['Yang','Wood','a tall tree — you grow straight up, stubbornly, and people shelter under you'],['Yin','Wood','a climbing vine — flexible, you find a way round anything and get where you want'],['Yang','Fire','the sun — warm, open, generous, and hard to ignore'],['Yin','Fire','a candle — you light up the people close to you and see what others miss'],['Yang','Earth','a mountain — steady, dependable, slow to move and hard to shake'],['Yin','Earth','a field — you nourish people and quietly make things grow'],['Yang','Metal','a blade — decisive, direct, you cut to what matters'],['Yin','Metal','a jewel — refined, exact, you shine under pressure'],['Yang','Water','the ocean — big, restless, you need to keep moving'],['Yin','Water','the rain — gentle, intuitive, you seep into everything']];
  function jdn(y,m,d){ var a=Math.floor((14-m)/12), yy=y+4800-a, mm=m+12*a-3; return d+Math.floor((153*mm+2)/5)+365*yy+Math.floor(yy/4)-Math.floor(yy/100)+Math.floor(yy/400)-32045; }
  /* day pillar changes at 11pm local (zi hour) */
  var bj=jdn(dp[0],dp[1],dp[2])+((tm[0]>=23&&timeKnown)?1:0), dayIdx=((bj+49)%60+60)%60, dm=STEM[dayIdx%10];
  var myAni=animalOf(dp[0],dp[1],dp[2]), yrAni=animalOf(now.getFullYear(),now.getMonth()+1,now.getDate());
  var CLASH=[['Rat','Horse'],['Ox','Goat'],['Tiger','Monkey'],['Rabbit','Rooster'],['Dragon','Dog'],['Snake','Pig']];
  var HARM=[['Rat','Ox'],['Tiger','Pig'],['Rabbit','Dog'],['Dragon','Rooster'],['Snake','Monkey'],['Horse','Goat']];
  var TRINE=[['Rat','Dragon','Monkey'],['Ox','Snake','Rooster'],['Tiger','Horse','Dog'],['Rabbit','Goat','Pig']];
  function rel(a,b){ if(a===b)return 'same';
    if(CLASH.some(function(p){return p.indexOf(a)>=0&&p.indexOf(b)>=0;}))return 'clash';
    if(HARM.some(function(p){return p.indexOf(a)>=0&&p.indexOf(b)>=0;}))return 'harmony';
    if(TRINE.some(function(t){return t.indexOf(a)>=0&&t.indexOf(b)>=0;}))return 'trine'; return ''; }
  var YREL={same:'This is your own animal’s year — in Chinese tradition that is a testing year, not an easy one. Wear red, take fewer risks.',clash:'This year’s animal clashes with yours — expect things to shake loose: a move, a change at work, a relationship turning.',harmony:'This year’s animal is your natural ally — help turns up and things move easier than usual.',trine:'This year’s animal is in your team — a good year to push, and people back you.','':'This year neither helps nor fights you — what you put in is what you get.'};
  var PREL={same:'you are alike — you get each other, and you fight about the same things',clash:'your animals clash — real friction, and real pull',harmony:'your animals are a natural pair — it feels easy',trine:'you are on the same team — you want the same things','':'no strong pull either way'};
  var cpeople=reads.filter(function(r){return r.p.dob;}).map(function(r){ var q=r.p.dob.split('-').map(Number), a=animalOf(q[0],q[1],q[2]); return {r:r,a:a,rel:rel(myAni,a),yr:rel(yrAni,a)}; });
  window.__chineseFacts=function(){ return 'My day master (the element of my birth day, the core of a BaZi chart) is '+dm[0]+' '+dm[1]+'. This year ('+now.getFullYear()+') is the year of the '+yrAni+'; with my '+myAni+' that is: '+(rel(yrAni,myAni)||'neutral')+'.'+
    (cpeople.length?(' My people: '+cpeople.map(function(c){return c.r.p.name+' is a '+c.a+' ('+(c.rel||'neutral')+' with me'+(c.yr==='clash'||c.yr==='same'?', and a hard year for them':'')+')';}).join('; ')+'.'):''); };
  window.__chineseComputed=function(){
    var dd=dm[2].split(' — '); var L=['At your core you are '+dm[0]+' '+dm[1]+', like '+dd[0]+'. '+dd[1].charAt(0).toUpperCase()+dd[1].slice(1)+'.', 'Your birth-year animal is the '+myAni+'. '+YREL[rel(yrAni,myAni)]];
    var strong=cpeople.filter(function(c){return c.rel||c.yr==='clash'||c.yr==='same';}); (strong.length?strong:cpeople).slice(0,3).forEach(function(c){ L.push(c.r.first+' is a '+c.a+': '+PREL[c.rel]+(c.yr==='clash'||c.yr==='same'?', and this is a rough year for them.':'.')); });
    return L.join(' '); };
  (function(){ var el=$('chineseRead'), c=load('prophexy.chinese2::'+pid,null); if(el&&!(c&&c.day===PX.tk()&&c.text))el.textContent=window.__chineseComputed();
    var cells=$('chineseCells'); if(cells){ var last=cells.lastElementChild; if(last)last.outerHTML='<div class="way"><span class="mono">Day master</span><span class="wv">'+dm[0]+' '+dm[1]+'</span><span class="wnote">'+esc(dm[2].split(' — ')[0])+' — the core of you</span></div>'; } })();

  /* ============ why: the real reasons behind today, each explained ============ */
  guard(function(){
    var box=$('behindRows'); if(!box)return;
    var dk=domOf(moonH), rows=[];
    function row(t,d){ rows.push('<div class="exp2"><span class="et">'+t+'</span><span class="ed">'+d+'</span></div>'); }
    row('The Moon is in your '+ord(moonH)+' house today — '+esc(HOUSE[moonH])+'.', esc(FORH[moonH])+' The Moon moves on in about two days, so this is a today thing.');
    var slow=transits.filter(function(t){ return t.b==='Saturn'||t.b==='Jupiter'||t.b==='Rahu'; });
    slow.forEach(function(t){ if(!t.dom)return; row(esc(BODYPLAIN[t.b].replace(/^the /,'').replace(/^./,function(c){return c.toUpperCase();}))+' is in your '+ord(t.h)+' house '+esc(durTxt(t))+'.', esc(EFF[t.b][t.dom][1])+' This is the long background to '+({love:'your love life',family:'your family life',work:'your work',friends:'your friendships',money:'your money',you:'your own life'}[t.dom])+', not just today.'); });
    var fast=transits.filter(function(t){ return (t.b==='Venus'||t.b==='Mars'||t.b==='Mercury')&&t.dom; })[0];
    if(fast)row(esc(BODYPLAIN[fast.b])+(fast.rx?' (moving backwards)':'')+' is in your '+ord(fast.h)+' house '+esc(durTxt(fast))+'.', esc(EFF[fast.b][fast.dom][1])+(fast.rx&&RXPLAIN[fast.b]?(' Because it’s moving backwards: '+RXPLAIN[fast.b]+'.'):''));
    reads.filter(function(r){ return r.today&&r.today[0].w>=2; }).slice(0,2).forEach(function(r){ row(esc(r.first)+': '+esc(r.today[0].k.replace(/^The /,'the '))+'.', esc(r.today[0].t)+' Keep that in mind when you deal with '+esc(r.first)+' today.'); });
    box.innerHTML=rows.join('');
  });
  /* week strip: which part of your life each day lands on */
  guard(function(){
    var cells=document.querySelectorAll('#week .wd'); if(!cells.length)return;
    cells.forEach(function(c,i){ var w=week[i+1]; if(!w)return; var ppl=reads.filter(function(x){ return (ROLEDOM[x.p.role]||'friends')===w.dom; }).map(function(x){return x.first;});
      var sp=document.createElement('span'); sp.className='wlife'; sp.textContent=(w.dom?DOM[w.dom].label:'You')+(ppl.length?(' · '+ppl[0]):''); c.appendChild(sp); });
  });

  /* ============ tonight's remedy: aimed at your actual pressure point ============ */
  guard(function(){
    var rb=$('rembecause'), rh=$('remhead'), rn=$('remnote'); if(!rb||!rh||!rn)return;
    var REMP={
      Saturn:{why:'Saturn is testing',act:function(N){return 'Six rounds of slow breathing, then write '+(N?N+' ':'')+'one honest line you won’t send yet.';},note:'Saturn rewards patience, not force. Say Om Sham Shanaishcharaya Namah eleven times, and on Saturday evening light a small lamp for it.'},
      Rahu:{why:'Rahu is stirring up',act:function(N){return 'Ten minutes with your phone in another room'+(N?', then decide what you actually want from '+N:'')+'.';},note:'Rahu feeds on restlessness. Say Om Ram Rahave Namah eighteen times before sleep, and keep tonight simple.'},
      Ketu:{why:'Ketu is pulling you away from',act:function(N){return 'Name one thing you are ready to stop carrying'+(N?' about '+N:'')+', out loud.';},note:'Ketu is about letting go. A short Ganesha prayer, Om Gam Ganapataye Namah, clears the way.'},
      Mars:{why:'Mars is heating up',act:function(N){return 'Move your body hard for twenty minutes before you talk to '+(N||'anyone')+' tonight.';},note:'Burn the heat off first. The Hanuman Chalisa once, slowly, turns it into courage instead of a fight.'},
      Jupiter:{why:'Jupiter is opening',act:function(N){return 'Write down three things that are already going right'+(N?' with '+N:'')+'.';},note:'Jupiter grows what you notice. Om Gurave Namah, nine times, with thanks.'}
    };
    var hard=reads.filter(function(r){ return r.p.vibe==='tense'||r.p.vibe==='complicated'; })[0];
    var dk=hard?(ROLEDOM[hard.p.role]||'friends'):null;
    var pick=null, W={Saturn:5,Rahu:4,Mars:3,Ketu:3,Jupiter:1};
    transits.forEach(function(t){ if(!REMP[t.b]||!t.dom)return; var sc=(W[t.b]||0)+(t.dom===dk?6:0)+(reads.some(function(r){return (ROLEDOM[r.p.role]||'friends')===t.dom;})?1:0);
      if(!pick||sc>pick.sc)pick={t:t,sc:sc}; });
    if(!pick)return;
    var t=pick.t, R=REMP[t.b], who=(hard&&t.dom===dk)?hard:reads.filter(function(r){return (ROLEDOM[r.p.role]||'friends')===t.dom;})[0];
    var AREA={love:'your relationship',family:'things at home',work:'your work',friends:'your friendships',money:'your money',you:'you'}[t.dom];
    rb.textContent='Because '+R.why+' '+(who?('things with '+who.first):AREA);
    rh.textContent=R.act(who?who.first:'');
    rn.textContent=R.note;
  });

  /* ============ the week: strongest / quietest from your chart, not just the numbers ============ */
  guard(function(){
    var cells=document.querySelectorAll('#week .wd'), wn=$('weeknote'); if(!cells.length||!wn)return;
    var GOODH={1:1,10:1.5,11:1.5,5:1,9:0.5,2:0.5}, BADH={8:-1,12:-1.5,6:-0.5};
    var benefic=transits.filter(function(t){return t.b==='Jupiter'||t.b==='Venus';}).map(function(t){return t.h;});
    var heavy=transits.filter(function(t){return t.b==='Saturn'||t.b==='Rahu';}).map(function(t){return t.h;});
    var sc=[], SD=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
    cells.forEach(function(c,i){ var w=week[i+1]; if(!w)return; var v=(GOODH[w.h]||0)+(BADH[w.h]||0)+(benefic.indexOf(w.h)>=0?2:0)+(heavy.indexOf(w.h)>=0?-1:0)+(c.classList.contains('best')?1:0)+(c.classList.contains('dim')?-0.5:0);
      sc.push({c:c,w:w,v:v}); });
    if(!sc.length)return;
    var best=sc.reduce(function(m,x){return x.v>m.v?x:m;}), worst=sc.reduce(function(m,x){return x.v<m.v?x:m;});
    cells.forEach(function(c){ c.classList.remove('best','dim'); }); best.c.classList.add('best'); if(worst!==best)worst.c.classList.add('dim');
    var bd=SD[best.w.d.getDay()], wd=SD[worst.w.d.getDay()];
    wn.textContent='Strongest '+bd+' — the Moon is in your '+ord(best.w.h)+' house, '+HOUSE[best.w.h]+'. Quietest '+wd+' — '+HOUSE[worst.w.h]+'. Hold the big ask for '+bd+'.';
  });

  /* ============ one question at a time, right under the reading, until I know enough ============ */
  function askNext(){
    if(window.PX_GUIDED)return;
    var old=$('oneQ'); if(old)old.remove();
    var le=$('lede'); if(!le)return;
    var Q=null;
    if(!life.love)Q={k:'love',q:'Are you seeing someone right now?',opts:['Single','Seeing someone','In a relationship','Married','It’s complicated']};
    else if(!life.work)Q={k:'work',q:'What do your days mostly go into?',opts:['A job','My own business','Freelance','Studying','Between things']};
    else if(/relationship|married|seeing|complicated|engaged/i.test(life.love)&&!life.people.some(function(p){return p.role==='partner';}))Q={k:'partner',q:'What’s their name?',input:'Their first name'};
    else if(!life.asked_hard&&!life.people.some(function(p){return p.vibe==='tense';}))Q={k:'hard',q:'Who is the hardest person in your life right now?',input:'Their first name',roles:['Partner','Mother','Father','Sibling','Boss','Colleague','Friend','Ex']};
    else if(!life.here&&!life.asked_here&&Math.abs(-now.getTimezoneOffset()/60-S.tzGuess(person.lat,person.lng))>=1)Q={k:'here',q:'Where do you live now?',input:'City'};
    else if(!life.mind)Q={k:'mind',q:'What do you keep thinking about lately?',input:'A decision, a person, a worry, a hope'};
    if(!Q)return;
    var el=document.createElement('div'); el.id='oneQ'; el.className='oneq';
    el.innerHTML='<span class="mono">So I can read you properly</span><p class="oq">'+esc(Q.q)+'</p>'+
      (Q.opts?'<div class="chips lchips">'+Q.opts.map(function(o){return '<button type="button" class="chip" data-v="'+esc(o)+'">'+esc(o)+'</button>';}).join('')+'</div>':'')+
      (Q.roles?'<div class="chips lchips" id="oqRole">'+Q.roles.map(function(o){return '<button type="button" class="chip" data-v="'+esc(o)+'">'+esc(o)+'</button>';}).join('')+'</div>':'')+
      (Q.input?'<div class="row oqrow"><input class="lin" id="oqIn" placeholder="'+esc(Q.input)+'" autocomplete="off"><button type="button" class="cbtn" id="oqGo">Tell me</button></div>':'')+
      '<button type="button" class="llink" id="oqSkip">Skip</button>';
    le.parentNode.insertBefore(el,le.nextSibling);
    function done(){ save(LK,life); reads=life.people.map(readPerson); renderAll(); renderTiming(); if(window.__lifeHero&&!(load('prophexy.daily::'+pid,{}).src||'').match(/switchboard|local|phoneline/))window.__lifeHero();
      if(PX.aiReady()&&window.__readNow){ try{localStorage.removeItem('prophexy.daily::'+pid);}catch(e){} window.__readNow(); } askNext(); }
    if(Q.opts)el.querySelectorAll('.chips:not(#oqRole) .chip').forEach(function(c){ c.addEventListener('click',function(){ life[Q.k]=c.dataset.v; done(); }); });
    var role='';
    if(Q.roles)el.querySelectorAll('#oqRole .chip').forEach(function(c){ c.addEventListener('click',function(){ el.querySelectorAll('#oqRole .chip').forEach(function(o){o.classList.remove('on');}); c.classList.add('on'); role=c.dataset.v; }); });
    if(Q.input){ var go=function(){ var v=$('oqIn').value.trim(); if(!v)return;
        if(Q.k==='partner')life.people.push({name:v,role:'partner',vibe:/complicated/i.test(life.love)?'complicated':''});
        else if(Q.k==='hard'){ var rk='other'; ROLES.forEach(function(r){ if(r[1]===role)rk=r[0]; });
          var ex=life.people.filter(function(p){return p.name.toLowerCase()===v.toLowerCase();})[0];
          if(ex)ex.vibe='tense'; else life.people.push({name:v,role:rk,vibe:'tense'}); life.asked_hard=1; }
        else if(Q.k==='here'){ life.asked_here=1; $('oqGo').disabled=true;
          var fin=function(h){ life.here=h; done(); };
          fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q='+encodeURIComponent(v)).then(function(r){return r.json();})
            .then(function(a){ var h=a&&a[0]; fin(h?{lat:+h.lat,lng:+h.lon,place:v}:{place:v}); }).catch(function(){ fin({place:v}); });
          return; }
        else life[Q.k]=v;
        done(); };
      $('oqGo').addEventListener('click',go); $('oqIn').addEventListener('keydown',function(e){ if(e.key==='Enter')go(); }); }
    $('oqSkip').addEventListener('click',function(){ if(Q.k==='hard')life.asked_hard=1; else if(Q.k==='here')life.asked_here=1; else if(Q.k==='partner')life.people.push({name:'my partner',role:'partner'}); else life[Q.k]='(skipped)'; save(LK,life); askNext(); });
  }
  askNext();

  /* ============ the day's timing: real sunrise/sunset, planetary hours, Rahu kaal ============ */
  function sunTimes(date,lat,lng){
    var R=Math.PI/180, n=Math.floor((Date.UTC(date.getFullYear(),date.getMonth(),date.getDate())-Date.UTC(date.getFullYear(),0,0))/86400000);
    var g=2*Math.PI/365*(n-1);
    var eq=229.18*(0.000075+0.001868*Math.cos(g)-0.032077*Math.sin(g)-0.014615*Math.cos(2*g)-0.040849*Math.sin(2*g));
    var decl=0.006918-0.399912*Math.cos(g)+0.070257*Math.sin(g)-0.006758*Math.cos(2*g)+0.000907*Math.sin(2*g)-0.002697*Math.cos(3*g)+0.00148*Math.sin(3*g);
    var c=(Math.cos(90.833*R)-Math.sin(lat*R)*Math.sin(decl))/(Math.cos(lat*R)*Math.cos(decl)); c=Math.max(-1,Math.min(1,c));
    var ha=Math.acos(c)/R, noon=720-4*lng-eq, base=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate());
    return {rise:new Date(base+(noon-4*ha)*60000), set:new Date(base+(noon+4*ha)*60000)};
  }
  function hm(d){ var h=d.getHours(), m=d.getMinutes(); return ((h%12)||12)+':'+(m<10?'0':'')+m+' '+(h<12?'AM':'PM'); }
  function renderTiming(){
    var H=(life.here&&life.here.lat!=null)?life.here:person, lat=H.lat!=null?H.lat:28.61, lng=H.lng!=null?H.lng:77.21, where=(life.here&&life.here.place)||person.place;
    var st=sunTimes(now,lat,lng), nx=new Date(now.getTime()+86400000), st2=sunTimes(nx,lat,lng);
    var CHAL=['Saturn','Jupiter','Mars','Sun','Venus','Mercury','Moon'], DAYR=['Sun','Moon','Mars','Mercury','Jupiter','Venus','Saturn'];
    var dayLen=(st.set-st.rise)/12, nightLen=(st2.rise-st.set)/12, start=CHAL.indexOf(DAYR[now.getDay()]), hours=[];
    for(var i=0;i<24;i++){ var a=i<12?new Date(st.rise.getTime()+i*dayLen):new Date(st.set.getTime()+(i-12)*nightLen);
      var b=new Date(a.getTime()+(i<12?dayLen:nightLen)); hours.push({p:CHAL[(start+i)%7],a:a,b:b}); }
    var dk=domOf(moonH);
    var WANT={love:['Venus','Moon'],family:['Moon','Venus'],work:['Sun','Jupiter','Mercury'],friends:['Mercury','Jupiter','Venus'],money:['Jupiter','Venus','Mercury'],you:['Sun','Jupiter']}[dk];
    var PH={Venus:'Venus’s hour — warmth lands, people soften',Moon:'the Moon’s hour — feelings are easy to share',Sun:'the Sun’s hour — you get seen and taken seriously',Jupiter:'Jupiter’s hour — things go your way and people say yes',Mercury:'Mercury’s hour — words come out right',Mars:'Mars’s hour — good for pushing, bad for talking',Saturn:'Saturn’s hour — slow, heavy, best for hard focused work'};
    var cand=hours.filter(function(h){ return h.b>now&&WANT.indexOf(h.p)>=0&&h.a.getHours()>=7&&h.a.getHours()<23; });
    var best=cand[0];
    var RK={0:8,1:2,2:7,3:5,4:6,5:4,6:3}, seg=(st.set-st.rise)/8, ri=RK[now.getDay()]-1, rk={a:new Date(st.rise.getTime()+ri*seg),b:new Date(st.rise.getTime()+(ri+1)*seg)};
    if(best){ var mw=$('movewhen'); if(mw)mw.textContent=hm(best.a)+' – '+hm(best.b); }
    var tr=$('timingRows'); if(!tr)return;
    var mv=($('move')&&$('move').textContent)||'';
    var rows=[];
    if(best)rows.push(['Best stretch · '+hm(best.a)+' – '+hm(best.b),'This is '+PH[best.p]+'. It’s the right hour for today’s move'+(mv?(': '+mv.charAt(0).toLowerCase()+mv.slice(1)):'.')]);
    var worst=hours.filter(function(h){ return h.b>now&&h.p==='Saturn'&&h.a.getHours()>=8&&h.a.getHours()<22; })[0];
    rows.push(['Let it pass · '+hm(rk.a)+' – '+hm(rk.b),'In Indian timekeeping this stretch is called Rahu kaal — a poor time to start anything new. Worked out from today’s sunrise ('+hm(st.rise)+') and sunset ('+hm(st.set)+')'+(where&&where!=='—'?(' in '+where):'')+'.']);
    if(worst&&(!best||worst.a>best.b||worst.b<best.a))rows.push(['Keep it light · '+hm(worst.a)+' – '+hm(worst.b),'Saturn’s hour — fine for focused work, bad for asking anyone for anything.']);
    tr.innerHTML=rows.map(function(r){ return '<div class="exp2"><span class="et">'+esc(r[0])+'</span><span class="ed">'+esc(r[1])+'</span></div>'; }).join('');
  }
  guard(renderTiming);

  /* ============ the part that never moves: a natal portrait, in plain words ============ */
  guard(function(){
    var box=$('youRows'); if(!box)return;
    var RISE={Aries:'direct and quick — people see someone who acts first',Taurus:'calm and solid — people see someone steady they can lean on',Gemini:'quick and chatty — people see someone curious and fun',Cancer:'warm and careful — people see someone who looks after them',Leo:'bright and confident — people notice you when you walk in',Virgo:'neat and sharp — people see someone capable and a little reserved',Libra:'easy and charming — people see someone fair and pleasant',Scorpio:'intense and private — people sense there is more to you',Sagittarius:'open and upbeat — people see someone honest and up for anything',Capricorn:'serious and capable — people see someone in charge',Aquarius:'different and independent — people see someone who does it their own way',Pisces:'soft and dreamy — people see someone gentle and hard to pin down'};
    var SUNH={1:'being yourself, out in front',2:'building security you can touch',3:'talking, writing, connecting people',4:'home and the people you call family',5:'making things and being enjoyed',6:'being useful and doing the work well',7:'partnership — you come alive with one other person',8:'depth, shared resources and what’s hidden',9:'meaning, travel and big ideas',10:'your work and your name in the world',11:'your circle, your causes, the future',12:'the inner life, and the work nobody sees'};
    var VENUS={Aries:'you fall fast and want to be chased back',Taurus:'you love with touch, food and time, and you are loyal',Gemini:'you need someone you can talk to for hours',Cancer:'you love by taking care, and you need to feel safe first',Leo:'you love big and need to be adored back',Virgo:'you show love by doing things for people',Libra:'you want partnership, fairness and beauty',Scorpio:'all or nothing — you love deeply and don’t forgive easily',Sagittarius:'you need freedom inside love',Capricorn:'you take love seriously and build it slowly',Aquarius:'you need a friend first and room to be yourself',Pisces:'you love with no walls, sometimes too much'};
    var SATH={1:'believing you are enough as you are',2:'trusting money will be there',3:'saying what you really think',4:'feeling safe at home — family asked a lot of you early',5:'letting yourself enjoy things without earning it',6:'not working yourself into the ground',7:'letting someone close without it feeling like a test',8:'trusting people with what is yours',9:'believing in something bigger',10:'feeling your work is recognised',11:'feeling you belong in a group',12:'resting without guilt'};
    var rows=[];
    if(timeKnown){ var rs=RISE[S.sign(ascLon)]; rows.push(['People meet you as '+S.sign(ascLon)+' rising.',rs.charAt(0).toUpperCase()+rs.slice(1)+'.']); }
    if(timeKnown)rows.push(['You are built for '+SUNH[house(natal.Sun)]+'.','Your Sun sits in your '+ord(house(natal.Sun))+' house'+(timeKnown?'':' (counted from your Sun sign; add a birth time to sharpen it)')+'. This is where you feel most alive.']);
    rows.push(['Your feelings run in '+S.sign(natal.Moon)+'.',MOONSIGN[S.sign(natal.Moon)].charAt(0).toUpperCase()+MOONSIGN[S.sign(natal.Moon)].slice(1)+'.']);
    rows.push(['In love, '+VENUS[S.sign(natal.Venus)]+'.','Your Venus is in '+S.sign(natal.Venus)+'.']);
    rows.push(['Your lifelong lesson is '+SATH[house(natal.Saturn)]+'.','Saturn sits in your '+ord(house(natal.Saturn))+' house. It gets easier after your first Saturn return, around 29, and easier again after 40.']);
    box.innerHTML=rows.map(function(r){ return '<div class="exp2"><span class="et">'+esc(r[0])+'</span><span class="ed">'+esc(r[1])+'</span></div>'; }).join('');
  });

  /* ============ memory: every prediction is logged, then followed up after its day ============ */
  var PK='prophexy.preds::'+pid, preds=load(PK,[]);
  var MONI={jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11};
  function dayKey(d){ return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }
  function parseWhen(t,from){ t=String(t||'').toLowerCase(); var base=new Date(from+'T12:00:00');
    var m=t.match(/(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/)||t.match(/(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{1,2})/);
    if(m){ var dd=+(isNaN(+m[1])?m[2]:m[1]), mm=MONI[(isNaN(+m[1])?m[1]:m[2]).slice(0,3)]; var d=new Date(base.getFullYear(),mm,dd,12); if(d<base-864e5*60)d.setFullYear(d.getFullYear()+1); return d; }
    if(/\btoday|tonight|this (morning|afternoon|evening)/.test(t))return base;
    if(/\btomorrow/.test(t))return new Date(base.getTime()+864e5);
    for(var i=0;i<7;i++){ if(t.indexOf(DAYN[i].toLowerCase())>=0){ var d2=new Date(base); var k=(i-base.getDay()+7)%7; d2.setDate(d2.getDate()+(k||7)); return d2; } }
    return null; }
  function logPred(id,text,due,area){ if(!text||!due)return; if(preds.some(function(x){return x.id===id;}))return;
    preds.push({id:id,t:String(text).slice(0,220),due:dayKey(due),a:area||'',v:''}); if(preds.length>60)preds=preds.slice(-60); save(PK,preds); }
  function firstSentence(t){ var m=String(t||'').match(/^[^.!?]+[.!?]/); return m?m[0]:String(t||''); }
  /* the daily reading */
  (function(){ var d=load('prophexy.daily::'+pid,null); if(d&&d.day&&d.line&&d.src&&d.src!=='computed'){
      var body=String(d.base||'').split('\n').slice(1).join(' ').trim();
      logPred('day:'+d.day,d.line+' — '+firstSentence(body),new Date(d.day+'T12:00:00'),'Today'); } })();
  /* the area-by-area reading: each dated WHEN */
  (function(){ var c=load(RK,null); if(!(c&&c.text))return; var pz=parseAreas(c.text);
    Object.keys(pz).forEach(function(k){ var a=pz[k]; var due=parseWhen(a.when,c.day); if(!due||!a.head)return;
      logPred('area:'+c.day+':'+k,(a.who?a.who+': ':'')+a.head+' — '+firstSentence(a.read),due,DOM[k].label); }); })();
  /* feed the follow-ups into every reading */
  var _ctx=window.__lifeContext;
  window.__lifeContext=function(){ var done=preds.filter(function(x){return x.v;}).slice(-8);
    return _ctx()+(done.length?('\nHOW MY PAST PREDICTIONS LANDED (learn from this; build on what came true, drop what missed):\n'+done.map(function(x){ return '- '+x.due+' '+x.t+' → '+({yes:'it happened',partly:'partly',no:'it did not happen'}[x.v])+(x.n?(' ("'+x.n+'")'):''); }).join('\n')):''); };
  /* ask about the oldest unanswered one whose day has passed */
  guard(function(){
    var today=dayKey(now), due=preds.filter(function(x){ return !x.v&&x.due<today; }).sort(function(a,b){return a.due<b.due?-1:1;})[0];
    var le=$('lede'); if(!due||!le)return;
    var el=document.createElement('div'); el.className='oneq followup';
    var dd=new Date(due.due+'T12:00:00'), when=(dayKey(new Date(now.getTime()-864e5))===due.due)?'Yesterday':('On '+DAYN[dd.getDay()]+' '+fmt(dd));
    el.innerHTML='<span class="mono">'+esc(when)+', I said</span><p class="oq">“'+esc(due.t)+'”</p><div class="chips lchips">'+
      [['yes','It happened'],['partly','Partly'],['no','It didn’t']].map(function(o){ return '<button type="button" class="chip" data-v="'+o[0]+'">'+o[1]+'</button>'; }).join('')+'</div>'+
      '<input class="lin" id="fuNote" placeholder="What actually happened? (optional)" hidden>';
    le.parentNode.insertBefore(el,le.nextSibling);
    el.querySelectorAll('.chip').forEach(function(c){ c.addEventListener('click',function(){
      due.v=c.dataset.v; save(PK,preds); el.querySelectorAll('.chip').forEach(function(o){o.classList.toggle('on',o===c);});
      var n=$('fuNote'); n.hidden=false; n.focus();
      n.onchange=function(){ due.n=n.value.trim().slice(0,200); save(PK,preds); el.querySelector('.mono').textContent='Kept — the next reading knows'; };
    }); });
  });

  /* ============ ask: questions from your own life, one tap ============ */
  guard(function(){
    var q=$('askQ'), go=$('askGo'); if(!q||!go)return;
    var Q=[];
    reads.forEach(function(r){ var N=r.first, role=r.p.role, v=r.p.vibe;
      if(role==='partner')Q.push(v==='complicated'||v==='tense'?'When do things get easier with '+N+'?':'Where is it going with '+N+'?');
      else if(role==='ex')Q.push('Is '+N+' really behind me?');
      else if(role==='boss')Q.push('How do I get '+N+' on my side this month?');
      else if(ROLEDOM[role]==='work'&&(v==='tense'||v==='complicated'))Q.push('Will '+N+' and I sort it out?');
      else if(ROLEDOM[role]==='family'&&v==='distant')Q.push('What would bring '+N+' and me closer?');
      else if(role==='friend'&&v==='distant')Q.push('Should I reach out to '+N+'?'); });
    if(real(life.mind))Q.unshift(/^(whether|if)\b/i.test(life.mind)?('Should I '+life.mind.replace(/^(whether|if)\s+(to\s+)?/i,'').replace(/\s+or\s+/,' or ')+'?'):('What should I do about '+String(life.mind).replace(/[.?!]+$/,'')+'?'));
    if(/single/i.test(life.love||''))Q.push('When will I meet someone who matters?');
    if(/between|not working/i.test(life.work||''))Q.push('When does work pick up for me?');
    Q=Q.filter(function(x,i){return Q.indexOf(x)===i;}).slice(0,4); if(!Q.length)return;
    var box=document.createElement('div'); box.className='chips askchips';
    box.innerHTML=Q.map(function(x){ return '<button type="button" class="chip">'+esc(x)+'</button>'; }).join('');
    var row=q.closest('.askrow'); row.parentNode.insertBefore(box,row.nextSibling);
    box.querySelectorAll('.chip').forEach(function(c){ c.addEventListener('click',function(){ q.value=c.textContent; go.click(); }); });
  });

  /* tomorrow's vision (vision.js) asks who tomorrow lands on */
  window.__lifeTomorrow=function(h){ try{
    var dk=domOf(h), t=new Date(now.getTime()+864e5); t.setHours(12,0,0,0); var tm=S.sign(S.lonOf('Moon',t));
    var inArea=reads.filter(function(r){ return (ROLEDOM[r.p.role]||'friends')===dk; });
    var moonOn=reads.filter(function(r){ return r.sunSign===tm; });
    var out='';
    if(inArea[0])out+=' It lands on '+inArea[0].first+(inArea[0].p.vibe==='tense'||inArea[0].p.vibe==='complicated'?(' — and things have been '+inArea[0].p.vibe+' between you, so go gently.'):'.');
    if(moonOn[0]&&moonOn[0]!==inArea[0])out+=' '+moonOn[0].first+' is more emotional than usual tomorrow.';
    return out; }catch(e){ return ''; } };

  /* four ways: each tradition's most personal marker, not just the Sun */
  guard(function(){
    var box=$('ways'); if(!box)return;
    function way(sys,val,note){ return '<div class="way"><span class="mono">'+sys+'</span><span class="wv">'+esc(val)+'</span><span class="wnote">'+esc(note)+'</span></div>'; }
    var lp=(function(){ var t=String(dp[0])+String(dp[1])+String(dp[2]); var n=t.split('').reduce(function(a,c){return a+ +c;},0); return red(n); })();
    box.innerHTML=
      way('Western',(timeKnown?S.sign(ascLon)+' rising, ':'')+'Moon in '+S.sign(natal.Moon),MOONSIGN[S.sign(natal.Moon)])+
      way('Vedic','Moon in '+nak[0],nak[1])+
      way('Chinese',dm[0]+' '+dm[1]+' '+myAni,dm[2].split(' — ')[1]||dm[2])+
      way('Numbers','Life path '+lp,'the lens under every day — '+(NW[lp]||''));
  });
  renderAll();

  // A narrow interface shared with the guided opening; never duplicate life-profile state.
  window.__lifeGuide={
    observations:function(){return computedHyps();},
    known:function(){return {love:real(life.love),work:real(life.work),workWhat:life.workWhat,mind:real(life.mind),people:life.people.map(function(p){return {name:p.name,role:p.role,note:p.note,vibe:p.vibe};}),facts:life.facts};},
    apply:function(input){
      (input.answers||[]).forEach(function(a){if(!a)return;life.facts=life.facts.filter(function(f){return f.t!==a.t;});if(a.value==='skip')return;
        life.facts.push({a:a.a,t:a.t,v:a.value,note:a.note||'',d:PX.tk()});
      });
      life.focus=input.focus;life.mind=input.concern||'';save(LK,life);
      try{localStorage.removeItem(RK);localStorage.removeItem(HK);localStorage.removeItem('prophexy.daily::'+pid);}catch(e){}
      renderAll();
    }
  };

  /* hand the ritual page what it needs: your houses and the full reading context */
  save('prophexy.chart::'+pid,{asc:ascIdx});
  try{ localStorage.setItem('prophexy.sys::'+pid,PX.sysPrompt()); }catch(e){}
})();
