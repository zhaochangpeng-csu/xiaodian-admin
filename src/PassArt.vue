<script setup lang="ts">
const stars = Array.from({ length: 114 }, (_, i) => ({
  x: (i * 53 + 9) % 440,
  y: (i * i * 31 + 11) % 167,
  r: [0.55, 1, 0.65, 0.6, 0.4][i % 5],
}))
</script>
<template>
  <svg class="pass-art" viewBox="0 0 600 448" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="sky" x2=".29" y2="1">
        <stop stop-color="#002f35" />
        <stop offset=".38" stop-color="#086359" />
        <stop offset=".66" stop-color="#40b99c" />
        <stop offset=".89" stop-color="#bcffcd" />
        <stop offset="1" stop-color="#fffad0" />
      </linearGradient>
      <linearGradient id="chrome" x2=".92" y2=".43">
        <stop stop-color="#70d0ae" />
        <stop offset=".22" stop-color="#efffe8" />
        <stop offset=".45" stop-color="#63bba4" />
        <stop offset=".61" stop-color="#0a6c61" />
        <stop offset=".9" stop-color="#bdfff1" />
        <stop offset="1" stop-color="#399183" />
      </linearGradient>
      <linearGradient id="glass" x2="1" y2=".6">
        <stop stop-color="#abffe9" stop-opacity=".24" />
        <stop offset=".4" stop-color="white" stop-opacity="0" />
        <stop offset=".62" stop-color="white" stop-opacity=".16" />
        <stop offset=".64" stop-color="white" stop-opacity=".04" />
        <stop offset="1" stop-color="white" stop-opacity="0" />
      </linearGradient>
      <linearGradient id="moon" x2=".2" y2="1">
        <stop stop-color="#ffffdb" />
        <stop offset=".62" stop-color="#b8ffd7" />
        <stop offset="1" stop-color="#66ccb0" />
      </linearGradient>
      <radialGradient id="glow">
        <stop stop-color="#c4ff96" />
        <stop offset="1" stop-color="#5debbe" stop-opacity="0" />
      </radialGradient>
      <filter id="blur" x="-80%" y="-200%" width="260%" height="500%">
        <feGaussianBlur stdDeviation="15" />
      </filter>
      <filter id="grain" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".74" numOctaves="3" stitchTiles="stitch" />
      </filter>
      <path
        id="ticket"
        d="M20 0H337a11 11 0 0 0 22 0h61q20 0 20 20v210q0 20-20 20h-61a11 11 0 0 0-22 0H20q-20 0-20-20V20Q0 0 20 0"
      />
      <clipPath id="clip"><use href="#ticket" /></clipPath>
      <path id="star" d="M0 -13Q1 -1 11 0Q1 1 0 13Q-1 1 -11 0Q-1 -1 0 -13Z" />
      <path id="pine" d="M0 0l-4 9 2-1-4 7 3-1-5 8 6-1v5h3v-5l7 1-5-8 3 1-5-8 2 1z" />
    </defs>
    <g stroke="white" stroke-width="1.3" opacity=".8" transform="rotate(-22 300 220)">
      <ellipse cx="300" cy="220" rx="334" ry="122" />
      <ellipse cx="300" cy="220" rx="358" ry="142" stroke-dasharray="3 7" />
      <circle cx="131" cy="115" r="4" fill="white" />
    </g>
    <g fill="#009c79">
      <use href="#star" transform="translate(72 117) scale(1.27)" />
      <use href="#star" transform="translate(93 96) scale(.58)" />
      <use href="#star" transform="translate(516 330) scale(1.4)" />
      <use href="#star" transform="translate(537 309) scale(.57)" />
      <circle cx="486" cy="56" r="3" />
      <circle cx="67" cy="328" r="3" />
    </g>
    <ellipse
      cx="310"
      cy="375"
      rx="173"
      ry="13"
      fill="#156b56"
      opacity=".32"
      filter="url(#blur)"
      transform="rotate(-5 310 375)"
    />
    <g transform="translate(300 222) rotate(-12) skewX(-3) translate(-220 -125)">
      <use href="#ticket" fill="#005542" opacity=".42" transform="translate(0 21)" filter="url(#blur)" />
      <use
        href="#ticket"
        fill="url(#chrome)"
        stroke="#1c766b"
        stroke-width="1.5"
        transform="translate(0 6)"
      />
      <use href="#ticket" fill="url(#chrome)" stroke="#2b8b76" transform="translate(0 3)" />
      <use href="#ticket" fill="url(#sky)" stroke="#dffff4" stroke-width="2" />
      <g clip-path="url(#clip)">
        <g fill="#fff">
          <circle v-for="(s, i) in stars" :key="i" v-bind="{ cx: s.x, cy: s.y, r: s.r }" />
          <use href="#star" transform="translate(193 39) scale(.56)" />
          <use href="#star" transform="translate(310 82) scale(.7)" />
          <use href="#star" transform="translate(232 101) scale(.34)" />
        </g>
        <circle cx="250" cy="150" r="122" opacity=".7" fill="url(#glow)" />
        <circle cx="250" cy="150" r="60" fill="url(#moon)" />
        <g stroke="#edfff5" opacity=".62">
          <circle cx="250" cy="150" r="67" stroke-dasharray="1 3" />
          <ellipse cx="250" cy="150" rx="103" ry="17" transform="rotate(-23 250 150)" />
          <path d="M251 48l57-28m-28 36 37-18M125 138l44-17" />
        </g>
        <path
          fill="#71c9ac"
          d="M0 130L76 164 127 150 160 176 200 152 219 166 265 144 288 152 336 114 390 155V250H0Z"
        />
        <path
          fill="#3b9e8b"
          d="M0 137L48 146 76 141 138 178 198 163 236 180 287 151 307 152 347 119 374 145V250H0Z"
        />
        <path fill="#146f67" d="M0 147L92 170 151 187 202 186 232 192 294 173 332 146 378 138V250H0Z" />
        <path fill="#8ce5be" d="M0 193H364V250H0Z" />
        <path
          fill="#d9ffd2"
          d="M220 193h59l-16 2 20 2-38 2 17 2-45 1 32 3-48 4 23-5-9-3 23-3-10-1 21-2z"
        />
        <path fill="#073f40" d="M0 160Q72 194 128 196L181 207 229 215 292 202 348 184 390 250H0Z" />
        <path fill="#002d31" d="M0 181Q81 213 188 216T360 179V250H0Z" />
        <g fill="#002d31">
          <use
            v-for="i in 24"
            :key="i"
            href="#pine"
            :transform="
              'translate(' +
              (365 - i * 4) +
              ' ' +
              (135 + i * 3 + ((i * 29) % 19)) +
              ') scale(' +
              (1.9 - (i % 4) * 0.18) +
              ')'
            "
          />
          <use
            v-for="i in 19"
            :key="'a' + i"
            href="#pine"
            :transform="
              'translate(' +
              i * 6 +
              ' ' +
              (134 + i * 2.9 + ((i * 31) % 17)) +
              ') scale(' +
              (2.1 - (i % 4) * 0.17) +
              ')'
            "
          />
        </g>
        <path d="M348 0H440V250H348Z" fill="#d6fbea" />
        <path d="M348 12V238" stroke="#146959" stroke-width="2" stroke-dasharray="5 5" />
        <g fill="#0b493f" transform="translate(420 26) rotate(90)">
          <rect
            v-for="i in 65"
            :key="i"
            :x="i * 3"
            width="1.4"
            :height="i % 7 ? 32 : 36"
            :style="{ width: [1, 2, 1, 0.5, 2.8][i % 5] + 'px' }"
          />
          <text
            x="100"
            y="51"
            text-anchor="middle"
            font-size="9"
            font-family="monospace"
            letter-spacing="2"
          >
            XY • 0001 • DEMO
          </text>
        </g>
        <path d="M0 0H440V250H0Z" filter="url(#grain)" opacity=".14" />
        <path d="M0 0H440V250H0Z" fill="url(#glass)" />
        <g fill="white" font-family="Arial,sans-serif">
          <g transform="translate(38 35) rotate(-28)" fill="none" stroke="white" stroke-width="1.6">
            <circle r="9" />
            <ellipse rx="16" ry="4" />
          </g>
          <text x="60" y="39" font-size="12" letter-spacing="2.6" font-weight="bold">XINGYU</text>
          <text x="24" y="90" font-weight="900" font-size="39" letter-spacing="-1.4">ISLAND</text>
          <text x="24" y="128" font-weight="900" font-size="39" letter-spacing="-1.4">PASS</text>
          <text x="25" y="230" font-size="10" letter-spacing="2.6">DIGITAL EDITION</text>
          <text x="318" y="230" text-anchor="end" font-weight="bold" font-size="11" letter-spacing="2">
            № 001
          </text>
        </g>
      </g>
    </g>
  </svg>
</template>
