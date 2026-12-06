---
title: Water Horizon
type: chart
status: stable
summary: "Голубая вода с единым контуром волн, отражением и преломлением света. Процент закреплён над водой."
tech: [WebGL2, GLSL, JavaScript, Device Motion, SwiftUI, WebKit, Core Motion]
tags: [water, hydration, tilt, sensor, gravity, refraction, вода, гидратация, наклон, преломление]
added: 2026-12-04
origin: own
source: "Движение воды в предоставленной видеозаписи"
platform: [mobile]
demo:
  path: demo/index.html
  background: auto
  grid: false
variants:
  - { id: js, label: WebGL2 + JavaScript, files: [water-surface.js, water.js, water.css, camera-roll.js] }
  - { id: swift, label: SwiftUI + Core Motion, files: [WaterHorizon.swift] }
poster: poster.webp
jobs: [feedback]
---

Поставьте ноутбук ровно и нажмите **Enable tilt**. Если браузер получает показания датчика, кнопка покажет **Tilt on**. Для ноутбуков без показаний есть **Camera tilt**. Разрешите доступ к камере, оставьте в кадре неподвижный фон с деталями и плавно наклоните ноутбук вбок. Демо оценивает поворот фона относительно первого кадра. Изображение обрабатывается в браузере. Микрофон выключен. **Stop camera** и уход со вкладки останавливают камеру. При слабом освещении или движении фона доступно перетаскивание, клавиши ←/→ и **Rock water**.

На телефоне нажмите **Enable tilt** или потяните кромку у стенки и отпустите. Для долива доступны порции 150 и 250 мл и своя порция через **Custom**.

### Движение и оптика

- При наклоне средний уровень стремится к горизонту. Уравнение волны на 96 точках обновляется с шагом 1/240 с. Возмущения отражаются от стенок и затухают. Оттягивание пальцем и накат у стенки деформируют одну и ту же поверхность. Весь объём рисуется по её контуру, а высота корректируется по площади заливки.
- Наклон поверхности и мелкая рябь задают нормаль. Один WebGL2-шейдер рассчитывает отражение по Френелю и преломляет изображение фона с показателем воды 1,333. Поглощение по длине оптического пути меняет цвет, а мягкие каустики ослабевают с глубиной. [Three.js Water](https://threejs.org/docs/pages/Water.html) · [Three.js Water2](https://github.com/mrdoob/three.js/blob/dev/examples/jsm/objects/Water2.js) · [GPU Gems: Water Simulation](https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models)
- Процент занимает фиксированное место между заголовком и кнопками. Новое значение появляется сразу при доливе, пока уровень воды плавно поднимается.

### Подключение

- **Веб.** Положите `camera-roll.js` рядом с `water.js`. Подключите `water.css` и `water-surface.js`, затем вызовите `mountWaterHorizon(container)` из модуля `water.js`. API браузера используется после нажатия Enable tilt.
- **iPhone, iOS 17+.** Добавьте `WaterHorizon.swift` в таргет, а `water-surface.js` из WebGL2-варианта — в Copy Bundle Resources. Вставьте `WaterHorizon(progress: Double(milliliters) / Double(goal))` с положительной целью. `WKWebView` запускает тот же шейдер и модель. `CMMotionManager` даёт гравитацию для горизонта, линейное ускорение для удара о стенку и наклон по глубине для блика. Добавьте в Info.plist `NSMotionUsageDescription`, например «Наклоняет поверхность воды в индикаторе». Горизонт определяется отношением компонент гравитации в координатах портретного экрана. Когда телефон лежит плашмя, проекция почти пропадает и поверхность плавно выравнивается. В симуляторе наклон можно имитировать перетаскиванием в центре.
- При включённом «Уменьшении движения» уровень меняется сразу, поверхность остаётся горизонтальной. При отсутствии WebGL2 Canvas 2D показывает упрощённую поверхность. Отклик датчиков на физическом iPhone требует проверки.
