---
title: Plan Saved Bounce
type: transition
status: stable
summary: "Синяя дуга замыкается в кольцо. Зелёный круг с галочкой поднимается, увеличивается и опускается на место виджета «План составлен»."
tech: [React, TypeScript, JavaScript, CSS, SVG]
tags: [progress, success, bounce, checkmark, save, schedule, прогресс, успех, отскок, галочка, сохранение, расписание]
added: 2026-12-08
origin: own
source: "Тренировки · PlanSavedNotice, src/components/Cards.jsx и src/workouts.css"
repo: "https://github.com/kloserock97-tech/trenirovki-vk-mini-app"
platform: [mobile]
demo:
  path: demo/index.html
  background: auto
  grid: false
variants:
  - { id: react, label: React + CSS, files: [PlanSavedBounce.tsx, plan-saved-bounce.js, plan-saved-bounce.d.ts, plan-saved-bounce.css] }
registry: plan-saved-bounce
jobs: [feedback, loading]
collections: [no-assets, playful]
poster: poster.webp
---

- Кольцо рисуется за 720 мс и остаётся замкнутым последние 72 мс. Заливка растёт из центра. Круг увеличивается с 48 до 60 px, поднимается на 15 px и опускается в виджет, уменьшаясь до 36 px.
- Переходы привязаны к завершению CSS-анимаций. После посадки «Повторить анимацию» запускает весь цикл заново.
- При уменьшении движения сразу появляется виджет. Текст статуса объявляется отдельной областью для скринридера.
- В React передайте содержимое экрана через `children` и подпись через `caption`. В приложении запускайте подтверждение после успешного сохранения.
