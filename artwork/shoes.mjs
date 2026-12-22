// Parametric side-view shoe drawings for the demo catalogue.
// Every shoe faces left, stands on y=700 and lives in a 1000x1000 box.

const clamp = (n) => Math.max(0, Math.min(255, Math.round(n)))
export function mix(hex, other, t) {
  const a = hex.match(/\w\w/g).map((v) => parseInt(v, 16))
  const b = other.match(/\w\w/g).map((v) => parseInt(v, 16))
  return '#' + a.map((v, i) => clamp(v + (b[i] - v) * t).toString(16).padStart(2, '0')).join('')
}
export const dark = (hex, t = 0.25) => mix(hex, '#1c0f14', t)
export const light = (hex, t = 0.25) => mix(hex, '#ffffff', t)

const P = (d, fill, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`
const S = (d, stroke, w = 5, extra = '') => `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`
const stitch = (d, stroke, w = 3.5) => S(d, stroke, w, 'stroke-dasharray="11 8"')

// Laces: bars laid across the throat between two points.
function laces(x1, y1, x2, y2, count, color, len = 62, tilt = 0.55) {
  let out = ''
  for (let i = 0; i < count; i += 1) {
    const t = i / (count - 1)
    const x = x1 + (x2 - x1) * t
    const y = y1 + (y2 - y1) * t
    const dx = len * Math.cos(tilt)
    const dy = len * Math.sin(tilt)
    out += S(`M ${x - dx * 0.35} ${y - dy * 0.35} Q ${x + dx * 0.25} ${y + dy * 0.05} ${x + dx * 0.72} ${y + dy * 0.8}`, dark(color, 0.35), 17)
    out += S(`M ${x - dx * 0.35} ${y - dy * 0.35} Q ${x + dx * 0.25} ${y + dy * 0.05} ${x + dx * 0.72} ${y + dy * 0.8}`, color, 11)
  }
  return out
}
const bow = (x, y, color, s = 1) => {
  const line = `M ${x} ${y} c ${-30 * s} ${-44 * s} ${-78 * s} ${-34 * s} ${-60 * s} ${-4 * s} c ${10 * s} ${16 * s} ${40 * s} ${12 * s} ${60 * s} ${4 * s} c ${20 * s} ${-46 * s} ${70 * s} ${-52 * s} ${66 * s} ${-18 * s} c ${-4 * s} ${20 * s} ${-40 * s} ${24 * s} ${-66 * s} ${18 * s} M ${x} ${y} c ${-6 * s} ${26 * s} ${-26 * s} ${44 * s} ${-44 * s} ${56 * s} M ${x} ${y} c ${14 * s} ${24 * s} ${30 * s} ${36 * s} ${50 * s} ${44 * s}`
  return S(line, dark(color, 0.35), 15) + S(line, color, 9)
}

const types = {
  runner: (c) => ({
    back: P('M 498 350 C 540 318 600 340 652 366 C 718 386 784 344 842 316 L 842 440 L 520 440 Z', c.lining),
    upper: 'M 128 616 C 116 572 148 532 212 516 C 292 496 344 470 402 420 C 442 384 468 350 504 338 C 526 332 542 344 556 364 C 596 416 684 420 748 380 C 776 362 802 330 830 318 C 856 310 872 328 874 356 C 878 424 908 486 906 570 C 780 596 640 606 520 610 C 400 616 250 626 128 616 Z',
    inside:
      P('M 100 640 C 90 540 190 500 262 500 C 236 548 250 590 300 640 Z', c.second) +
      P('M 940 300 L 940 640 L 700 640 C 760 580 800 500 790 330 Z', c.second) +
      P('M 402 410 L 520 330 L 566 372 L 470 470 C 430 500 380 520 330 520 L 300 490 Z', dark(c.main, 0.22)) +
      P('M 420 640 C 470 560 560 500 700 470 L 720 516 C 620 540 550 580 520 640 Z', c.accent) +
      P('M 560 640 C 590 590 650 550 736 532 L 744 562 C 690 576 650 600 632 640 Z', c.accent),
    over:
      stitch('M 262 506 C 240 550 254 584 296 612', dark(c.second, 0.35)) +
      stitch('M 788 344 C 796 480 766 552 712 588', dark(c.second, 0.35)) +
      laces(332, 480, 500, 362, 5, c.lace) +
      S('M 836 316 C 858 296 884 304 882 332', c.accent, 16),
    sole:
      P('M 92 644 C 84 606 118 596 160 602 C 300 614 420 606 520 602 C 650 596 780 578 902 556 C 942 580 946 640 922 676 C 910 694 884 702 850 702 L 206 702 C 142 702 100 684 92 644 Z', c.sole) +
      P('M 96 656 C 300 676 620 668 934 624 C 936 648 932 664 922 678 C 910 696 884 704 850 704 L 206 704 C 146 704 106 688 96 656 Z', c.outsole) +
      S('M 640 632 C 700 626 770 616 836 600', dark(c.sole, 0.2), 9) +
      S('M 690 652 C 740 648 790 640 840 630', dark(c.outsole, 0.25), 7),
  }),

  court: (c) => ({
    back: P('M 494 356 C 540 322 600 356 650 384 C 712 400 774 362 834 330 L 834 460 L 520 460 Z', c.lining),
    upper: 'M 126 634 C 114 586 140 548 202 530 C 292 506 346 476 406 424 C 442 392 470 356 502 344 C 524 337 542 348 554 368 C 588 420 672 428 742 390 C 776 370 800 340 828 331 C 852 327 865 342 867 366 C 871 442 894 502 893 616 Z',
    inside:
      P('M 100 660 C 96 548 190 516 280 510 C 316 540 320 590 300 660 Z', c.second) +
      P('M 402 404 L 520 330 L 580 390 C 540 450 500 520 420 556 C 380 560 340 540 316 506 Z', c.second) +
      P('M 780 330 L 880 330 L 884 440 C 850 446 812 444 784 432 Z', c.accent) +
      P('M 560 640 L 640 470 L 690 460 L 622 640 Z', c.accent),
    over:
      stitch('M 278 520 C 308 548 312 590 298 620', dark(c.second, 0.3)) +
      stitch('M 420 546 C 494 512 532 446 566 396', dark(c.second, 0.3)) +
      stitch('M 786 424 C 816 436 846 438 872 434', dark(c.accent, 0.35)) +
      [0, 1, 2, 3].map((i) => `<circle cx="${220 + i * 22}" cy="${566 - i * 6}" r="5" fill="${dark(c.second, 0.35)}"/>`).join('') +
      laces(338, 478, 500, 366, 5, c.lace),
    sole:
      P('M 106 640 C 104 626 116 620 132 620 L 890 602 C 904 602 911 611 911 624 L 906 678 C 904 694 893 702 876 702 L 152 702 C 126 702 113 686 110 664 Z', c.sole) +
      P('M 110 670 L 908 664 L 906 680 C 904 694 893 702 876 702 L 152 702 C 128 702 114 690 110 670 Z', c.outsole) +
      stitch('M 134 640 L 888 622', dark(c.sole, 0.25)),
  }),

  hightop: (c) => ({
    back: P('M 502 214 C 560 172 760 166 836 196 L 830 260 L 510 270 Z', c.lining),
    upper: 'M 124 632 C 118 582 150 552 216 540 C 302 524 352 490 397 430 C 442 368 482 290 506 216 C 513 197 529 191 549 193 C 640 201 730 201 800 187 C 825 183 837 197 839 221 C 843 360 881 480 888 616 Z',
    inside:
      P('M 60 660 C 60 540 180 520 262 528 C 300 560 304 610 290 660 Z', '#f3f1ec') +
      P('M 386 440 C 440 380 486 280 504 196 L 566 190 C 552 300 500 420 420 500 C 380 520 340 520 320 508 Z', dark(c.main, 0.2)) +
      P('M 806 180 L 850 180 L 896 640 L 846 640 Z', c.accent),
    over:
      stitch('M 560 214 C 546 310 498 424 424 500 C 400 540 396 580 402 610', light(c.main, 0.45)) +
      stitch('M 796 206 C 806 360 832 480 840 606', light(c.main, 0.45)) +
      `<circle cx="690" cy="330" r="58" fill="#f3f1ec"/><circle cx="690" cy="330" r="45" fill="none" stroke="${c.accent}" stroke-width="7"/>` +
      P('M 664 346 C 672 318 690 304 708 306 C 716 308 716 320 712 330 C 706 346 688 352 664 346 Z', c.accent) +
      laces(340, 492, 524, 226, 8, c.lace, 60, 0.42),
    sole:
      P('M 104 640 C 102 624 116 618 134 618 L 886 600 C 902 600 909 610 909 624 L 905 680 C 903 695 892 702 874 702 L 154 702 C 126 702 112 686 108 664 Z', c.sole) +
      S('M 116 648 L 904 630', c.accent, 8) +
      P('M 110 680 L 906 676 C 904 694 892 702 874 702 L 154 702 C 130 702 116 694 110 680 Z', c.outsole),
  }),

  pump: (c) => ({
    back: P('M 322 530 C 400 548 580 470 836 312 C 760 420 600 530 470 566 C 400 582 345 560 322 530 Z', c.lining),
    upper: 'M 98 688 C 94 660 140 632 200 606 C 250 584 290 556 322 530 C 345 560 400 582 470 560 C 590 520 720 420 834 316 C 852 306 865 320 865 340 C 869 390 872 430 863 480 C 800 470 740 488 680 530 C 590 596 480 682 340 699 L 130 700 C 112 700 100 697 98 688 Z',
    inside: P('M 780 300 L 900 300 L 900 500 L 742 500 C 790 440 800 380 780 300 Z', dark(c.main, 0.14)) + (c.cap ? P('M 80 720 L 80 600 L 214 580 C 236 630 236 680 210 720 Z', c.cap) : ''),
    over: S('M 322 530 C 345 560 400 582 470 560 C 590 520 720 420 834 316', dark(c.main, 0.35), 5),
    sole:
      P('M 866 470 C 872 530 848 610 842 702 L 806 702 C 808 620 788 556 738 494 C 780 470 822 462 866 470 Z', c.heel || c.main) +
      P('M 866 470 C 872 530 848 610 842 702 L 826 702 C 832 610 846 530 836 466 Z', dark(c.heel || c.main, 0.3)) +
      S('M 102 698 L 338 702 C 482 684 592 598 682 534 C 742 492 802 474 862 482', dark(c.sole, 0.15), 11),
  }),

  maryjane: (c) => ({
    back: S('M 648 424 C 706 420 742 452 748 486', dark(c.main, 0.35), 30) + P('M 352 536 C 440 560 640 500 840 398 C 760 480 640 560 510 580 C 430 592 372 572 352 536 Z', c.lining),
    upper: 'M 98 688 C 92 650 130 616 200 596 C 270 576 320 560 352 536 C 372 570 430 590 510 574 C 640 548 750 480 838 402 C 854 392 868 404 868 422 C 874 470 878 520 870 574 C 780 566 700 588 620 632 C 540 676 440 700 330 700 L 124 700 C 108 700 100 697 98 688 Z',
    inside: P('M 80 720 L 80 580 L 232 560 C 256 610 250 670 226 720 Z', c.cap || dark(c.main, 0.14)),
    over:
      P('M 478 588 C 486 520 536 440 640 408 C 662 402 676 420 664 438 C 600 462 552 512 546 574 Z', c.main) +
      S('M 478 588 C 486 520 536 440 640 408', light(c.main, 0.35), 5) +
      `<circle cx="514" cy="560" r="17" fill="${c.accent}"/><circle cx="510" cy="556" r="6" fill="${light(c.accent, 0.6)}"/>` +
      S('M 352 536 C 372 570 430 590 510 574 C 640 548 750 480 838 402', dark(c.main, 0.35), 5),
    sole:
      P('M 872 562 L 866 702 L 712 702 C 720 660 714 624 688 598 C 750 570 810 560 872 562 Z', c.heel || c.main) +
      P('M 872 562 L 866 702 L 816 702 C 826 660 830 610 822 566 Z', dark(c.heel || c.main, 0.28)) +
      P('M 712 688 L 867 688 L 866 704 L 712 704 Z', dark(c.sole, 0.3)) +
      S('M 102 699 L 332 703 C 442 702 542 678 622 635 C 690 598 760 574 820 570', dark(c.sole, 0.1), 12),
  }),

  ballet: (c) => ({
    back: P('M 340 550 C 460 590 700 560 850 508 C 760 570 660 606 560 610 C 450 616 366 594 340 550 Z', c.lining),
    upper: 'M 92 678 C 92 640 140 612 210 598 C 270 586 310 572 340 550 C 366 590 450 612 560 604 C 680 594 770 560 848 510 C 864 502 876 514 876 530 C 882 580 886 630 880 676 C 878 690 868 696 850 696 L 118 696 C 102 696 92 690 92 678 Z',
    inside: P('M 60 720 L 60 570 L 214 560 C 240 610 238 670 214 720 Z', c.cap || dark(c.main, 0.12)),
    over:
      S('M 340 550 C 366 590 450 612 560 604 C 680 594 770 560 848 510', c.cap || dark(c.main, 0.3), 13) +
      P('M 342 560 C 306 524 262 528 262 556 C 262 584 308 588 342 566 C 366 596 418 604 422 576 C 426 548 376 538 342 560 Z', c.cap || dark(c.main, 0.3)) +
      `<circle cx="342" cy="563" r="11" fill="${light(c.cap || c.main, 0.25)}"/>`,
    sole:
      P('M 96 686 L 880 684 L 876 702 L 700 704 L 696 697 L 112 702 Z', c.sole) +
      P('M 690 692 L 879 690 L 875 706 L 692 706 Z', dark(c.sole, 0.35)),
  }),

  loafer: (c) => ({
    back: P('M 446 432 C 540 470 720 470 846 400 L 830 500 L 520 520 Z', c.lining),
    upper: 'M 98 662 C 88 610 130 570 200 552 C 290 528 370 490 440 440 C 460 427 482 422 500 432 C 530 482 610 504 694 484 C 752 468 792 436 828 412 C 848 402 865 413 867 434 C 873 510 886 580 884 658 Z',
    inside:
      P('M 396 470 L 498 424 L 560 486 L 590 670 L 446 670 Z', c.second) +
      P('M 800 400 L 900 400 L 900 670 L 820 670 C 836 580 828 480 800 400 Z', dark(c.main, 0.14)),
    over:
      S('M 150 592 C 180 560 300 556 402 472', dark(c.main, 0.42), 8) +
      stitch('M 158 606 C 196 576 310 572 410 490', light(c.main, 0.3)) +
      stitch('M 412 480 L 458 652', light(c.second, 0.35)) + stitch('M 548 488 L 576 648', light(c.second, 0.35)) +
      (c.metal
        ? `<rect x="454" y="536" width="96" height="34" rx="17" fill="none" stroke="${c.metal}" stroke-width="12" transform="rotate(6 502 553)"/>`
        : P('M 462 556 C 484 536 520 534 548 550 L 552 578 C 524 562 490 564 466 584 Z', dark(c.second, 0.55))) +
      S('M 500 432 C 530 482 610 504 694 484 C 752 468 792 436 828 412', dark(c.main, 0.35), 6),
    sole:
      P('M 90 656 L 890 650 L 888 680 L 640 682 C 560 684 480 702 380 704 L 160 704 C 116 704 92 690 90 656 Z', c.sole) +
      P('M 676 676 L 888 674 L 884 706 L 682 706 Z', dark(c.sole, 0.35)) +
      stitch('M 116 668 L 872 662', light(c.sole, 0.35)),
  }),

  oxford: (c) => ({
    back: P('M 504 382 C 600 410 740 410 846 360 L 830 470 L 540 480 Z', c.lining),
    upper: 'M 94 658 C 84 606 128 570 200 552 C 300 528 370 480 440 412 C 462 392 486 378 508 379 C 530 381 542 396 554 410 C 610 442 692 440 754 410 C 788 394 806 374 828 367 C 850 363 863 378 865 400 C 871 490 888 570 886 654 Z',
    inside:
      P('M 60 690 L 60 540 L 252 520 C 292 570 290 630 262 690 Z', c.cap || dark(c.main, 0.12)) +
      P('M 330 510 L 520 370 L 590 420 C 580 520 520 600 470 690 L 400 690 C 420 620 400 550 330 510 Z', dark(c.main, 0.14)) +
      P('M 780 370 L 900 370 L 900 690 L 780 690 C 830 600 820 480 780 370 Z', c.cap || dark(c.main, 0.12)),
    over:
      stitch('M 252 538 C 286 576 284 620 266 652', light(c.main, 0.35)) + stitch('M 238 540 C 272 580 270 620 252 652', light(c.main, 0.35)) +
      stitch('M 344 514 C 408 550 428 610 412 650', light(c.main, 0.3)) +
      stitch('M 582 430 C 574 520 520 590 478 650', light(c.main, 0.3)) +
      stitch('M 790 398 C 826 490 832 580 794 650', light(c.main, 0.3)) +
      (c.brogue ? [0, 1, 2, 3, 4].map((i) => `<circle cx="${226 - i * 2 + Math.abs(i - 2) * -7}" cy="${556 + i * 20}" r="6" fill="${dark(c.main, 0.55)}"/>`).join('') +
        [[166, 588], [150, 604], [182, 604], [166, 620], [148, 634], [184, 634]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5.5" fill="${dark(c.main, 0.55)}"/>`).join('') : '') +
      laces(372, 484, 494, 398, 4, c.lace, 66, 0.62) +
      S('M 554 410 C 610 442 692 440 754 410 C 788 394 806 374 828 367', dark(c.main, 0.4), 6),
    sole:
      P('M 86 654 L 892 646 L 890 678 L 640 680 C 560 682 480 702 380 704 L 158 704 C 112 704 88 690 86 654 Z', c.sole) +
      P('M 672 674 L 890 672 L 886 706 L 678 706 Z', dark(c.sole, 0.4)) +
      stitch('M 112 666 L 874 658', light(c.sole, 0.4)),
  }),

  chelsea: (c) => ({
    back: P('M 488 224 C 560 184 760 180 840 214 L 836 270 L 492 280 Z', c.lining) + S('M 806 214 C 806 158 852 158 850 218', c.second, 20),
    upper: 'M 98 658 C 90 604 134 572 210 556 C 320 532 400 490 450 410 C 480 360 487 300 486 238 C 486 225 494 218 507 218 L 820 210 C 834 210 842 218 842 232 C 844 340 860 420 876 510 C 886 560 887 610 886 654 Z',
    inside:
      P('M 586 200 L 736 200 C 736 320 704 410 652 452 C 612 410 588 320 586 200 Z', c.second) +
      P('M 800 480 L 920 460 L 920 680 L 800 680 C 826 620 826 540 800 480 Z', dark(c.main, 0.13)),
    over:
      [0, 1, 2, 3, 4, 5].map((i) => S(`M ${606 + i * 22} 224 C ${606 + i * 21} 300 ${618 + i * 14} 360 ${636 + i * 7} ${404 + (i % 2) * 6}`, dark(c.second, 0.3), 5)).join('') +
      stitch('M 574 224 C 578 330 606 420 652 468 C 710 420 746 330 748 222', light(c.main, 0.3)) +
      S('M 652 470 C 640 540 560 600 470 650', dark(c.main, 0.32), 5),
    sole:
      P('M 88 654 L 892 648 L 890 678 L 660 680 C 580 682 490 702 390 704 L 160 704 C 114 704 90 690 88 654 Z', c.sole) +
      P('M 680 674 L 890 672 L 886 706 L 686 706 Z', dark(c.sole, 0.4)) +
      stitch('M 114 666 L 874 660', light(c.sole, 0.35)),
  }),

  boot: (c) => ({
    back: P('M 484 176 C 560 130 760 126 838 166 L 834 230 L 490 240 Z', c.lining),
    upper: 'M 98 644 C 90 590 134 556 210 542 C 310 522 384 480 430 400 C 462 340 475 270 481 192 C 483 177 493 170 507 170 L 813 164 C 831 164 839 174 839 190 C 843 320 870 460 880 644 Z',
    inside:
      P('M 60 690 L 60 520 L 250 510 C 288 560 288 610 262 690 Z', dark(c.main, 0.13)) +
      P('M 420 410 C 460 340 476 260 480 160 L 548 160 C 540 280 500 400 440 480 C 400 520 350 530 320 512 Z', dark(c.main, 0.24)) +
      P('M 470 150 L 850 150 L 846 226 C 730 240 600 242 474 236 Z', c.second) +
      P('M 780 440 L 920 420 L 920 690 L 800 690 C 826 600 816 510 780 440 Z', dark(c.main, 0.13)),
    over:
      stitch('M 252 530 C 280 566 280 600 266 638', light(c.main, 0.4)) +
      stitch('M 548 240 C 536 330 496 420 442 482 C 424 540 430 590 446 638', light(c.main, 0.4)) +
      stitch('M 482 242 C 600 250 730 248 844 232', light(c.main, 0.4)) +
      stitch('M 790 446 C 826 520 830 590 814 638', light(c.main, 0.4)) +
      laces(352, 494, 514, 200, 8, c.lace, 62, 0.42),
    sole:
      P('M 86 640 L 888 630 L 890 672 L 86 684 Z', c.sole) +
      P('M 86 668 L 890 656 L 886 704 L 700 706 L 690 688 L 640 690 L 632 706 L 560 706 L 552 692 L 492 692 L 484 706 L 412 706 L 404 692 L 344 692 L 336 706 L 264 706 L 256 692 L 210 692 L 202 706 L 150 706 C 112 704 90 692 86 668 Z', dark(c.sole, 0.35)) +
      stitch('M 110 654 L 872 644', c.accent),
  }),

  tallboot: (c) => ({
    back: P('M 478 96 C 550 58 750 54 826 88 L 822 140 L 482 150 Z', c.lining),
    upper: 'M 102 690 C 98 650 140 620 210 600 C 330 566 420 510 462 420 C 490 350 481 220 476 110 C 476 96 484 88 498 88 L 802 80 C 818 80 826 90 826 104 C 824 240 814 330 836 410 C 852 462 876 500 870 574 C 790 564 710 586 630 632 C 550 677 450 700 340 700 L 126 700 C 110 700 103 698 102 690 Z',
    inside:
      P('M 640 60 L 860 60 L 900 600 L 760 600 C 700 500 640 300 640 60 Z', dark(c.main, 0.12)) +
      P('M 440 380 L 860 340 L 880 400 L 440 450 Z', dark(c.main, 0.2)),
    over:
      stitch('M 646 92 C 640 260 690 440 760 572', light(c.main, 0.35)) +
      S('M 474 392 C 560 398 720 384 826 362', c.accent, 17) + `<rect x="560" y="370" width="50" height="46" rx="6" fill="none" stroke="${c.metal || '#d9a24a'}" stroke-width="10"/>`,
    sole:
      P('M 874 562 L 868 702 L 712 702 C 720 660 714 624 688 598 C 750 570 810 560 874 562 Z', c.heel || dark(c.main, 0.3)) +
      P('M 874 562 L 868 702 L 818 702 C 828 660 832 610 824 566 Z', dark(c.heel || c.main, 0.45)) +
      S('M 106 699 L 340 703 C 450 702 552 678 632 635 C 700 598 766 574 826 570', dark(c.sole, 0.1), 13),
  }),

  sandal: (c) => ({
    back:
      P('M 226 640 C 240 580 300 548 352 552 C 390 556 404 590 408 640 Z', dark(c.main, 0.4)) +
      S('M 600 606 C 640 520 720 452 812 438', dark(c.main, 0.4), 26),
    upper: 'M 190 654 C 196 580 250 520 326 506 C 376 498 402 512 420 540 L 454 640 C 420 660 380 668 330 670 C 270 672 220 668 190 654 Z',
    inside: '',
    over:
      stitch('M 208 640 C 220 580 266 532 330 520 C 370 514 392 524 406 548', light(c.main, 0.4)) +
      S('M 372 520 C 470 500 560 470 640 420', c.main, 34) +
      S('M 640 420 C 700 382 800 388 840 432 C 868 470 872 540 868 610', c.main, 34) +
      S('M 640 420 C 700 460 780 470 846 446', c.main, 30) +
      `<rect x="700" y="438" width="46" height="42" rx="6" fill="none" stroke="${c.metal || '#d9a24a'}" stroke-width="9" transform="rotate(12 720 458)"/>` +
      stitch('M 384 518 C 474 498 560 468 634 424', light(c.main, 0.4)),
    sole:
      P('M 92 664 C 98 640 134 636 176 642 C 330 662 460 636 600 624 C 720 614 820 602 882 600 C 900 602 904 640 896 664 C 888 692 870 704 840 704 L 150 704 C 108 704 88 690 92 664 Z', c.sole) +
      P('M 94 680 C 300 690 640 684 898 654 C 890 690 870 706 840 706 L 150 706 C 116 706 98 696 94 680 Z', dark(c.outsole || c.sole, 0.35)) +
      stitch('M 120 658 C 340 682 560 644 880 620', light(c.sole, 0.4)),
  }),

  slide: (c) => ({
    back: P('M 226 636 C 244 570 300 540 356 540 C 400 542 416 590 420 636 Z', dark(c.main, 0.45)) + P('M 500 620 C 510 540 560 492 612 488 C 650 486 668 540 674 610 Z', dark(c.main, 0.45)),
    upper: 'M 178 650 C 186 560 252 500 330 490 C 384 484 412 494 428 518 L 456 646 L 466 632 C 470 534 520 462 592 446 C 644 436 672 448 682 470 L 712 628 L 700 660 L 180 660 Z',
    inside: P('M 456 646 L 466 632 L 480 670 L 440 670 Z', dark(c.main, 0.5)),
    over:
      stitch('M 196 636 C 208 564 262 514 334 504 C 380 498 404 506 416 526 L 440 630', light(c.main, 0.4)) +
      stitch('M 484 622 C 492 540 534 476 596 460 C 640 450 660 458 668 476 L 694 612', light(c.main, 0.4)) +
      `<rect x="272" y="548" width="72" height="58" rx="8" fill="none" stroke="${c.metal || '#d9a24a'}" stroke-width="12" transform="rotate(-18 308 577)"/>` + S('M 280 590 L 344 566', c.metal || '#d9a24a', 9) +
      `<rect x="552" y="506" width="72" height="58" rx="8" fill="none" stroke="${c.metal || '#d9a24a'}" stroke-width="12" transform="rotate(-14 588 535)"/>` + S('M 558 546 L 624 526', c.metal || '#d9a24a', 9),
    sole:
      P('M 88 640 C 96 612 134 612 176 622 C 330 654 460 632 600 616 C 720 604 800 580 872 562 C 896 562 908 600 902 634 C 896 682 878 704 846 704 L 160 704 C 104 704 80 676 88 640 Z', c.sole) +
      `<g opacity=".55">${[[130, 660], [180, 676], [240, 668], [300, 684], [380, 672], [450, 682], [520, 664], [600, 676], [680, 656], [740, 672], [800, 640], [850, 662], [860, 610]].map(([x, y]) => `<ellipse cx="${x}" cy="${y}" rx="11" ry="5" fill="${dark(c.sole, 0.45)}"/>`).join('')}</g>` +
      P('M 92 684 L 890 680 C 882 698 868 706 846 706 L 160 706 C 124 706 102 698 92 684 Z', dark(c.outsole || c.sole, 0.6)),
  }),

  giveh: (c) => {
    let knit = ''
    for (let row = 0; row < 13; row += 1) {
      for (let col = 0; col < 40; col += 1) {
        const x = 70 + col * 21 + (row % 2) * 10
        const y = 424 + row * 19
        knit += `<path d="M ${x} ${y} l 9 9 l 9 -9" fill="none" stroke="${dark(c.main, 0.3)}" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"/>`
      }
    }
    return {
      back: P('M 440 456 C 540 500 720 500 852 424 L 846 540 L 480 540 Z', c.lining),
      upper: 'M 74 612 C 106 600 160 590 220 574 C 320 546 380 500 430 462 C 448 449 468 447 485 460 C 542 510 652 518 742 482 C 782 464 806 440 829 429 C 847 423 860 434 862 452 C 868 520 882 580 882 642 L 110 652 C 88 652 72 636 74 612 Z',
      inside: knit + P('M 800 400 L 900 400 L 900 660 L 836 660 C 846 580 836 490 800 400 Z', c.accent) + P('M 40 670 L 40 590 L 150 580 C 170 610 170 640 156 670 Z', c.accent),
      over:
        S('M 485 460 C 542 510 652 518 742 482 C 782 464 806 440 829 429', c.accent, 13) +
        S('M 485 460 C 470 520 400 570 330 600', c.accent, 9) + S('M 512 480 C 500 540 440 590 380 622', c.accent, 6) +
        stitch('M 812 440 C 838 520 844 590 838 638', light(c.accent, 0.45)),
      sole:
        P('M 66 608 C 78 650 112 656 152 656 L 886 638 C 896 660 892 692 874 702 L 190 704 C 126 704 74 676 66 608 Z', c.sole) +
        S('M 108 664 L 886 656', dark(c.sole, 0.35), 4) + S('M 134 678 L 884 672', dark(c.sole, 0.35), 4) + S('M 170 691 L 878 687', dark(c.sole, 0.35), 4),
    }
  },
}

export const shoeTypes = Object.keys(types)

let uid = 0
// Returns an SVG fragment in the 1000x1000 space.
export function shoe(type, colors) {
  const c = { main: '#7a1f2e', second: '#7a1f2e', accent: '#d9a24a', lining: '#e6cfae', sole: '#efe9dc', outsole: '#c98d4b', lace: '#f3f1ec', ...colors }
  const part = types[type](c)
  uid += 1
  const id = `s${uid}`
  return `
  <defs>
    <clipPath id="c${id}"><path d="${part.upper}"/></clipPath>
    <mask id="sh${id}"><rect width="1000" height="1000" fill="#fff"/><path d="${part.upper}" transform="translate(-20 -30)" fill="#000"/></mask>
    <mask id="hi${id}"><rect width="1000" height="1000" fill="#fff"/><path d="${part.upper}" transform="translate(12 15)" fill="#000"/></mask>
  </defs>
  <g>
    ${part.back || ''}
    <path d="${part.upper}" fill="${c.main}"/>
    <g clip-path="url(#c${id})">${part.inside || ''}
      <rect width="1000" height="1000" fill="#1c0f14" opacity=".2" mask="url(#sh${id})"/>
      <rect width="1000" height="1000" fill="#fff" opacity=".26" mask="url(#hi${id})"/>
    </g>
    ${part.sole || ''}
    ${part.over || ''}
  </g>`
}

export const grain = (opacity = 0.16) => `
  <filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 .1  0 0 0 0 .05  0 0 0 0 .08  0 0 0 -1.6 1.05"/><feComposite in2="SourceGraphic" operator="in"/><feComponentTransfer><feFuncA type="linear" slope="${opacity}"/></feComponentTransfer><feMerge result="g"><feMergeNode/></feMerge><feMerge><feMergeNode in="SourceGraphic"/><feMergeNode in="g"/></feMerge></filter>`

export const doc = (w, h, body, defs = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}"><defs>${grain()}${defs}</defs>${body}</svg>`
