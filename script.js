const cityDropdowns = document.querySelectorAll('.city-dropdown');
const cityDescriptions = document.querySelectorAll('.city-description');
const upChevrons = document.querySelectorAll('.chevron-up');
const downChevrons = document.querySelectorAll('.chevron-down');

console.log(cityDropdowns);
console.log(cityDescriptions);
console.log(upChevrons);
console.log(downChevrons);

for (let i = 0; i < cityDropdowns.length; i++) {
    cityDropdowns[i].addEventListener('click', () => {
        cityDescriptions[i].toggleAttribute('hidden');
        upChevrons[i].toggleAttribute('hidden');
        downChevrons[i].toggleAttribute('hidden');
    });
}
console.log(upChevrons[0].hidden);
console.log(downChevrons[0].hidden);
const wrap = document.querySelector('.box-wrap');
const ro = new ResizeObserver(([e]) => {
    wrap.style.setProperty('--box-scale', e.contentRect.width / 220);
});
ro.observe(wrap);
