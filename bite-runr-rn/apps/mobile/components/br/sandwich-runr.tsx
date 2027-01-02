import { memo } from "react";
import Svg, { Ellipse, G, Path } from "react-native-svg";
import { BR } from "@/lib/br-theme";

export const SandwichRunr = memo(function SandwichRunr({
  width = 320,
}: {
  width?: number;
}) {
  return (
    <Svg
      width={width}
      height={(width * 285) / 360}
      viewBox="0 0 360 285"
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
      accessible={false}
      pointerEvents="none"
    >
      <G stroke={BR.ink} strokeWidth="3.6" fill={BR.paper}>
        <Ellipse
          cx="180"
          cy="258"
          rx="104"
          ry="5"
          fill={BR.ink}
          stroke="none"
        />
        <G strokeWidth="2.7">
          <Path d="M64 61h34m-50 9h34M29 130h32m-10 9h15M45 149h12M68 83h10M26 192h34" />
        </G>
        <Path
          fill={BR.ink}
          d="M147 162Q149 185 129 203L88 194L83 206Q133 231 145 219L170 175M188 171Q216 165 234 180Q240 187 232 225L215 223Q220 195 207 195L180 195Z"
        />
        <G transform="rotate(18 78 204)">
          <Path
            d="M75 188Q89 186 101 197L96 217L84 219Q95 242 72 247Q46 250 40 231Q36 213 58 177Q71 168 75 188Z"
            fill={BR.orange}
          />
          <Path d="M61 177Q38 232 72 247Q48 253 38 238Q27 224 52 176Z" />
          <Path d="M82 216l-9 5m9 2-8 5M94 195l-7 22" />
        </G>
        <G transform="rotate(-14 242 231)">
          <Path
            d="M214 206h26q4 10 10 13Q291 202 293 237Q289 249 201 241Q198 226 214 206Z"
            fill={BR.orange}
          />
          <Path d="M202 234Q244 240 293 231l1 9Q275 251 199 242Z" />
          <Path d="M243 219l4 8m5-10 4 8m-49-11 33 1" />
        </G>
        <Path d="M237 119Q282 154 303 92" strokeWidth="13" stroke={BR.ink} />
        <G transform="rotate(12 305 88)">
          <Path d="M291 93Q274 82 281 65Q287 55 294 64Q286 39 300 41Q306 41 308 57Q309 36 321 43Q327 46 321 61Q340 42 343 58Q345 65 329 77Q326 92 312 95Z" />
          <Path d="M294 64Q316 58 314 69Q312 74 304 74Q307 79 303 84M291 92l24 3-2 9-25-3Z" />
        </G>
        <G transform="rotate(-11 174 130) translate(-14 18) scale(1.08 .86)">
          <Path
            d="M74 123Q68 168 109 176Q184 187 249 174Q275 168 275 130Z"
            fill={BR.orange}
          />
          <Path
            d="M84 155Q91 168 114 168m13 1h12"
            stroke={BR.paper}
            strokeWidth="5"
          />
          <Path
            d="M82 129Q63 151 99 148Q114 163 138 148Q153 162 177 149Q206 163 215 150Q266 167 266 140Q292 139 274 120"
            fill="#a8bd51"
          />
          <Path
            d="M76 117Q60 132 84 136L101 134L135 145L158 135L207 145L239 132Q280 151 281 122Z"
            fill={BR.ink}
          />
          <Path
            d="M81 114L275 119L257 140L222 126L179 142L151 124L118 137Z"
            fill="#ffd551"
          />
          <Path
            d="M66 112Q65 48 158 45Q267 36 281 105Q287 121 270 123Q151 115 85 123Q64 128 66 112Z"
            fill={BR.orange}
          />
          <Path
            d="M78 98Q87 63 144 57m14-1 9-1"
            stroke={BR.paper}
            strokeWidth="6"
          />
          <G strokeWidth="2.6">
            <Path d="M110 82l6-3m24-11 6 2m-13 23 5-2m-39 17 6-3m65-40 5 3m61 3 3 4m20 18 3 4m-108 6 4-1m-28 59 6 1m88 1 5-2" />
          </G>
          <G fill={BR.ink} stroke="none">
            <Ellipse cx="186" cy="85" rx="5" ry="11" />
            <Ellipse cx="215" cy="84" rx="5" ry="11" />
            <Path d="M181 99Q203 106 226 94Q210 124 181 99" />
          </G>
          <Path
            d="M177 100l5-4m41-3 6 3M180 71l7-2m22-1 5 1"
            strokeWidth="2.8"
          />
          <Path d="M149 -6l11 58" />
          <Ellipse cx="154" cy="26" rx="20" ry="13" fill="#acbf4d" />
          <Ellipse cx="165" cy="25" rx="6" ry="8" fill={BR.orange} />
          <Path d="M141 25l6-4" stroke={BR.paper} />
        </G>
        <Path d="M121 124Q86 117 74 156" strokeWidth="12" stroke={BR.ink} />
        <G transform="rotate(18 70 165)">
          <Path d="M83 158Q97 169 86 186Q82 193 74 188Q61 200 55 190Q44 193 41 184Q31 180 39 167Q44 155 64 156Z" />
          <Path d="M79 167Q62 159 59 169Q59 175 73 176L74 188M46 174l-4 10m16-5-3 11M58 150h28v10H58Z" />
        </G>
      </G>
      <Path
        fill={BR.ink}
        stroke="none"
        transform="translate(264 34) scale(1.1)"
        d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
      />
      <Path
        fill={BR.orange}
        stroke="none"
        transform="translate(319 145) scale(1.3)"
        d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
      />
      <Path
        fill={BR.ink}
        stroke="none"
        transform="translate(300 165) scale(0.6)"
        d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
      />
      <Path
        fill={BR.orange}
        stroke="none"
        transform="translate(39 97) scale(0.9)"
        d="M0 -12 Q1 -1 10 0 Q1 1 0 12 Q-1 1 -10 0 Q-1 -1 0 -12Z"
      />
    </Svg>
  );
});
