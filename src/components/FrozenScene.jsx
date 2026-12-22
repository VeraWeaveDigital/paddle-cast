/** A paddler frozen into the lake, and a better-dressed fish underneath. Decorative. */
export function FrozenScene({ className = '' }) {
  return (
    <svg viewBox="0 0 400 240" className={`block w-full ${className}`} aria-hidden="true">
      <rect width="400" height="240" fill="#16233F" />
      {/* far shore */}
      <path d="M0 116 L22 88 34 102 52 74 70 100 84 84 104 116Z M286 116 L306 86 318 100 338 70 358 98 372 80 400 112V116Z" fill="#101B31" />
      <path d="M52 74 44 87 52 84 59 86Z M338 70 330 82 338 79 346 82Z M306 86 300 95 306 92 311 94Z" fill="#F5F7FA" opacity=".8" />

      {/* under the ice */}
      <rect y="140" width="400" height="100" fill="#0B2E4F" />
      <path d="M0 240V214C60 200 110 226 180 216S310 200 400 218V240Z" fill="#081020" opacity=".6" />

      {/* paddler */}
      <g className="shiver">
        {/* paddle, held across the lap */}
        <path d="M112 74 286 100" stroke="#F5F7FA" strokeWidth="5" strokeLinecap="round" />
        <ellipse cx="103" cy="72.5" rx="20" ry="9" transform="rotate(8.5 103 72.5)" fill="#4285F4" />
        <ellipse cx="295" cy="101.5" rx="20" ry="9" transform="rotate(8.5 295 101.5)" fill="#4285F4" />
        {/* body */}
        <path d="M173 126C172 98 180 82 200 82S228 98 227 126Z" fill="#F2C14E" />
        <path d="M183 92C172 94 164 84 158 83M217 94C228 100 236 97 243 95" stroke="#F2C14E" strokeWidth="13" strokeLinecap="round" fill="none" />
        <circle cx="157" cy="81" r="7.5" fill="#FF8576" />
        <circle cx="244" cy="94" r="7.5" fill="#FF8576" />
        {/* head */}
        <circle cx="200" cy="60" r="19" fill="#BFE3F2" />
        <path d="M181 55C181 35 219 35 219 55Z" fill="#FF8576" />
        <rect x="177" y="50" width="46" height="10" rx="5" fill="#F5F7FA" />
        <circle cx="200" cy="35" r="7" fill="#F5F7FA" />
        <circle cx="193" cy="66" r="2" fill="#0B1426" />
        <circle cx="208" cy="66" r="2" fill="#0B1426" />
        <path d="M194 74l3-2 3 2 3-2 3 2" stroke="#0B1426" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        {/* scarf */}
        <path d="M182 79C192 87 208 87 218 79L220 87C208 95 192 95 180 87Z" fill="#4285F4" />
        <path d="M209 88 214 110 223 107 217 86Z" fill="#4285F4" />
        {/* icicles */}
        <path d="M122 78l4 17 4-16ZM134 80l3 11 3-10ZM258 98l3 13 4-12ZM270 100l4 19 4-18Z" fill="#CDEFF7" />
      </g>

      {/* kayak, sunk to the deck in ice */}
      <path d="M70 110C112 124 152 122 200 122S288 124 330 110C318 142 276 156 200 156S82 142 70 110Z" fill="#00B8D4" />
      <path d="M70 110C112 124 152 122 200 122S288 124 330 110C327 118 322 124 316 129C280 134 120 134 84 129C78 124 73 118 70 110Z" fill="#5FD8EA" />
      <ellipse cx="200" cy="124" rx="36" ry="5" fill="#0B1426" />

      {/* ice sheet */}
      <path d="M0 137C30 131 58 138 88 134S128 141 160 137 214 142 246 137 300 131 324 136 372 131 400 136V159L380 156 366 166 350 157 316 160 300 170 286 158 230 160 214 168 200 159 140 158 126 169 112 158 60 160 46 167 34 157 0 160Z" fill="#CDEFF7" />
      <path d="M0 137C30 131 58 138 88 134S128 141 160 137 214 142 246 137 300 131 324 136 372 131 400 136V143C360 139 330 145 290 143S200 149 150 145 50 146 0 144Z" fill="#F5F7FA" />
      <path d="M96 148l12 5 8-4M288 149l-10 5 -14-3" stroke="#5FD8EA" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />

      {/* fish, dressed for it */}
      <g className="drift">
        <path d="M296 203 326 186C322 198 322 208 326 220Z" fill="#7EA9FF" />
        <ellipse cx="268" cy="203" rx="38" ry="20" fill="#7EA9FF" />
        <path d="M262 206C270 202 280 205 283 213 274 217 265 214 262 206Z" fill="#4285F4" />
        <circle cx="247" cy="199" r="6.5" fill="#F5F7FA" />
        <circle cx="248.5" cy="196" r="3" fill="#0B1426" />
        <path d="M240 194.5 254 193" stroke="#4285F4" strokeWidth="3" strokeLinecap="round" />
        <path d="M233 211C238 208 242 209 245 211" stroke="#0B1426" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M249 186C249 170 281 168 283 185Z" fill="#F2C14E" />
        <rect x="245" y="182" width="42" height="8" rx="4" transform="rotate(-2 266 186)" fill="#F5F7FA" />
        <circle cx="266" cy="171" r="5" fill="#F5F7FA" />
      </g>
      <g fill="none" stroke="#7EA9FF" strokeWidth="1.5" opacity=".7"><circle cx="218" cy="194" r="4" /><circle cx="210" cy="181" r="2.5" /></g>

      {/* snow */}
      <g className="snow" fill="#F5F7FA">
        {[[30, 30], [66, 56], [92, 18], [140, 40], [262, 22], [282, 62], [322, 34], [374, 48], [352, 14]].map(([x, y], i) => (
          <circle key={x} cx={x} cy={y} r={i % 3 ? 2 : 3} opacity=".75" />
        ))}
      </g>
    </svg>
  )
}
