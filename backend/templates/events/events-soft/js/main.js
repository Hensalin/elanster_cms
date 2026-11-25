document.documentElement.classList.add('js');
document.querySelector('.menu').onclick=function(){document.querySelector('nav ul').classList.toggle('open')};
var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12});
document.querySelectorAll('.reveal').forEach(function(el){io.observe(el)});
