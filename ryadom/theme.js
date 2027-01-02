// Тема и язык до первой отрисовки
window.applyTheme=()=>{let t,c,l;try{t=localStorage.ryadomTheme;c=localStorage.ryadomColor;l=localStorage.ryadomLang}catch{}
const d=document.documentElement,k=t==='dark'||((!t||t==='auto')&&matchMedia('(prefers-color-scheme:dark)').matches);d.dataset.t=k?'dark':'light';d.dataset.c=c||'0';d.lang=l==='kk'?'kk':'ru';document.querySelector('meta[name=theme-color]').content=(k?['#14171f','#121815','#1a1517','#15171a']:['#f1f4fa','#f0f5f1','#f8f3f2','#f3f4f5'])[c||0]};
applyTheme();matchMedia('(prefers-color-scheme:dark)').addEventListener('change',applyTheme);
