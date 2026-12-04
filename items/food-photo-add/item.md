---
title: Food Photo Add
type: transition
status: stable
summary: "После выбора фото гречки снимок увеличивается, его фон рассыпается на частицы, а блюдо перелетает в карточку завтрака."
tech: [Swift, Core Graphics, AVFoundation, HTML, CSS]
tags: [food, nutrition, photo, particles, motion, еда, питание, фото, частицы]
added: 2026-12-04
origin: own
source: "Реконструкция по видеозаписи и двум экранам СберЗдоровья"
platform: [mobile]
demo:
  path: demo/index.html
  background: auto
  grid: false
variants:
  - { id: swift, label: Swift, files: [render.swift] }
jobs: [feedback]
poster: poster.jpg
loop: loop.mp4
---

- 0,6–1,9 с. Кольцо отмечает касание «Распознать по фото». Фотопикер выезжает снизу, фон затемняется. Второе кольцо отмечает выбор снимка.
- 1,9–2,4 с. Снимок растёт из плитки до центра за счёт интерполяции положения и масштаба. Фотопикер и экран добавления уходят вниз.
- 2,4–3,6 с. Круглая маска сохраняет блюдо. За её краем фрагменты фотографии расходятся и растворяются. Блюдо уменьшается по дуге, карточка «Гречка» проявляется в разделе «Завтрак».
- Превью воспроизводит пятисекундный MP4 с частотой 60 кадров/с. Фотопикер в ролике демонстрационный. Для пересборки запустите `swift -O render.swift` из папки `variants/swift` на macOS.
- Фото гречки кадрировано для анимации. [Ijon, Wikimedia Commons](https://commons.wikimedia.org/wiki/File:Гречка_(каша).jpg). [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
