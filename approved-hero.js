const hero=document.querySelector('.approved-hero');
if(hero){
 const copy={
 fr:{eyebrow:'✦ ABONNEMENTS DIGITAUX PREMIUM',line1:'Vos applis',line2:'premium,',line3:'en un seul endroit',and:'et',subtitle:'Netflix · ChatGPT · Claude et plus',mobileSubtitle:'Vos applications et IA préférées, en un seul endroit.',cta:'Voir le catalogue',catalog:'Catalogue',reviews:'Avis clients',support:'Assistance'},
 en:{eyebrow:'✦ PREMIUM DIGITAL SUBSCRIPTIONS',line1:'Your premium',line2:'apps,',line3:'all in one place',and:'and',subtitle:'Netflix · ChatGPT · Claude and more',mobileSubtitle:'Your favorite apps and AI, all in one place.',cta:'View the catalogue',catalog:'Catalogue',reviews:'Reviews',support:'Support'},
 ar:{eyebrow:'✦ اشتراكات رقمية مميزة',line1:'تطبيقاتك',line2:'المميزة،',line3:'في مكان واحد',and:'و',subtitle:'Netflix · ChatGPT · Claude والمزيد',mobileSubtitle:'تطبيقاتك المفضلة والذكاء الاصطناعي، في مكان واحد.',cta:'شوف العروض',catalog:'المنتجات',reviews:'التقييمات',support:'الدعم'}
 };
 function translate(){const labels=copy[document.documentElement.lang.slice(0,2)]||copy.fr;hero.querySelectorAll('[data-hero-copy]').forEach(n=>n.textContent=labels[n.dataset.heroCopy]||'')}
 new MutationObserver(translate).observe(document.documentElement,{attributes:true,attributeFilter:['lang']});translate();
 const reduced=matchMedia('(prefers-reduced-motion: reduce)'),tiles=[...hero.querySelectorAll('.approved-tile')];let frame=0;
 function draw(){frame=0;if(reduced.matches)return;const progress=Math.max(0,Math.min(1,-hero.getBoundingClientRect().top/hero.offsetHeight));tiles.forEach((tile,i)=>{tile.style.setProperty('--travel',progress*[-35,-18,-40][i]+'px');tile.style.setProperty('--zoom',1-progress*[.08,.04,.07][i])})}
 function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
 addEventListener('scroll',schedule,{passive:true});reduced.addEventListener('change',schedule);draw();
}
