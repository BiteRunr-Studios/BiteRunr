<script lang="ts" module>
  // pose: mid-stride but still. run: moving. rest: standing. oops: fallen over.
  export type RunrMood = "pose" | "run" | "rest" | "oops";
</script>

<script lang="ts">
  let { mood = "pose" }: { mood?: RunrMood } = $props();
</script>

<!-- The app's SandwichRunr artwork. Keep the paths in step with components/br/sandwich-runr.tsx. -->
<svg
  class={mood}
  viewBox="0 0 360 285"
  fill="none"
  stroke-linecap="round"
  stroke-linejoin="round"
  aria-hidden="true"
>
<g stroke="#531C10" stroke-width="3.6" fill="#FFF5DC">
<ellipse class="shadow"
      cx="180"
      cy="258"
      rx="104"
      ry="5"
      fill="#531C10"
      stroke="none"
    />
    <g class="wind" stroke-width="2.7">
      <path d="M64 61h34m-50 9h34M29 130h32m-10 9h15M45 149h12M68 83h10M26 192h34" />
    </g>
    <g class="body">
<path
      fill="#531C10"
      d="M147 162Q149 185 129 203L88 194L83 206Q133 231 145 219L170 175M188 171Q216 165 234 180Q240 187 232 225L215 223Q220 195 207 195L180 195Z"
    />
    <g transform="rotate(18 78 204)">
      <path
        d="M75 188Q89 186 101 197L96 217L84 219Q95 242 72 247Q46 250 40 231Q36 213 58 177Q71 168 75 188Z"
        fill="#FF6A1F"
      />
      <path d="M61 177Q38 232 72 247Q48 253 38 238Q27 224 52 176Z" />
      <path d="M82 216l-9 5m9 2-8 5M94 195l-7 22" />
    </g>
    <g transform="rotate(-14 242 231)">
      <path
        d="M214 206h26q4 10 10 13Q291 202 293 237Q289 249 201 241Q198 226 214 206Z"
        fill="#FF6A1F"
      />
      <path d="M202 234Q244 240 293 231l1 9Q275 251 199 242Z" />
      <path d="M243 219l4 8m5-10 4 8m-49-11 33 1" />
    </g>
    <path d="M237 119Q282 154 303 92" stroke-width="13" stroke="#531C10" />
    <g transform="rotate(12 305 88)">
      <path d="M291 93Q274 82 281 65Q287 55 294 64Q286 39 300 41Q306 41 308 57Q309 36 321 43Q327 46 321 61Q340 42 343 58Q345 65 329 77Q326 92 312 95Z" />
      <path d="M294 64Q316 58 314 69Q312 74 304 74Q307 79 303 84M291 92l24 3-2 9-25-3Z" />
    </g>
    <g transform="rotate(-11 174 130) translate(-14 18) scale(1.08 .86)">
      <path
        d="M74 123Q68 168 109 176Q184 187 249 174Q275 168 275 130Z"
        fill="#FF6A1F"
      />
      <path
        d="M84 155Q91 168 114 168m13 1h12"
        stroke="#FFF5DC"
        stroke-width="5"
      />
      <path
        d="M82 129Q63 151 99 148Q114 163 138 148Q153 162 177 149Q206 163 215 150Q266 167 266 140Q292 139 274 120"
        fill="#a8bd51"
      />
      <path
        d="M76 117Q60 132 84 136L101 134L135 145L158 135L207 145L239 132Q280 151 281 122Z"
        fill="#531C10"
      />
      <path
        d="M81 114L275 119L257 140L222 126L179 142L151 124L118 137Z"
        fill="#ffd551"
      />
      <path
        d="M66 112Q65 48 158 45Q267 36 281 105Q287 121 270 123Q151 115 85 123Q64 128 66 112Z"
        fill="#FF6A1F"
      />
      <path
        d="M78 98Q87 63 144 57m14-1 9-1"
        stroke="#FFF5DC"
        stroke-width="6"
      />
      <g stroke-width="2.6">
        <path d="M110 82l6-3m24-11 6 2m-13 23 5-2m-39 17 6-3m65-40 5 3m61 3 3 4m20 18 3 4m-108 6 4-1m-28 59 6 1m88 1 5-2" />
      </g>
      {#if mood === "oops"}
  <path d="M179 77l13 15m0-15-13 15M208 77l13 15m0-15-13 15M186 108Q203 94 220 107" stroke-width="5" fill="none" />
{:else}
  <g fill="#531C10" stroke="none">
        <ellipse cx="186" cy="85" rx="5" ry="11" />
        <ellipse cx="215" cy="84" rx="5" ry="11" />
        <path d="M181 99Q203 106 226 94Q210 124 181 99" />
      </g>
      <path
        d="M177 100l5-4m41-3 6 3M180 71l7-2m22-1 5 1"
        stroke-width="2.8"
      />
{/if}
      <path d="M149 -6l11 58" />
      <ellipse cx="154" cy="26" rx="20" ry="13" fill="#acbf4d" />
      <ellipse cx="165" cy="25" rx="6" ry="8" fill="#FF6A1F" />
      <path d="M141 25l6-4" stroke="#FFF5DC" />
    </g>
    <path d="M121 124Q86 117 74 156" stroke-width="12" stroke="#531C10" />
    <g transform="rotate(18 70 165)">
      <path d="M83 158Q97 169 86 186Q82 193 74 188Q61 200 55 190Q44 193 41 184Q31 180 39 167Q44 155 64 156Z" />
      <path d="M79 167Q62 159 59 169Q59 175 73 176L74 188M46 174l-4 10m16-5-3 11M58 150h28v10H58Z" />
    </g>
  </g>
</g>
  <path
    class="star"
    fill="#531C10"
    stroke="none"
    transform="translate(264 34) scale(1.1)"
    d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
  />
  <path
    class="star"
    fill="#FF6A1F"
    stroke="none"
    transform="translate(319 145) scale(1.3)"
    d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
  />
  <path
    class="star"
    fill="#531C10"
    stroke="none"
    transform="translate(300 165) scale(0.6)"
    d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
  />
  <path
    class="star"
    fill="#FF6A1F"
    stroke="none"
    transform="translate(39 97) scale(0.9)"
    d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
  />
</svg>

<style>
  svg {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
  }
  .shadow {
    transform-box: fill-box;
    transform-origin: center;
  }
  .run .body {
    animation: bounce 0.52s cubic-bezier(0.35, 0, 0.65, 1) infinite alternate;
  }
  .run .shadow {
    animation: shrink 0.52s cubic-bezier(0.35, 0, 0.65, 1) infinite alternate;
  }
  .run .wind {
    animation: wind 0.7s linear infinite;
  }
  .rest .wind,
  .oops .wind,
  .oops .star {
    display: none;
  }
  .oops .body {
    transform: rotate(-9deg);
    transform-origin: 180px 258px;
  }
  @keyframes bounce {
    to {
      transform: translateY(-9px) rotate(1.2deg);
    }
  }
  @keyframes shrink {
    to {
      scale: 0.86 1;
    }
  }
  @keyframes wind {
    from {
      transform: translateX(12px);
      opacity: 0;
    }
    40% {
      opacity: 1;
    }
    to {
      transform: translateX(-16px);
      opacity: 0;
    }
  }
</style>
