import React from 'react';
import { ControllerInputState } from '../types';

interface ControllerSVGProps {
  inputState: ControllerInputState | null;
  compact?: boolean;
  micMuted?: boolean;
}

export const ControllerSVG: React.FC<ControllerSVGProps> = React.memo(({
  inputState,
  compact = false,
  micMuted: micMutedProp = false,
}) => {
  const b = inputState?.buttons;
  const sticks = inputState?.sticks;
  const triggers = inputState?.triggers;
  const touch = inputState?.touchpad;

  const lxDx = (sticks?.lxNorm ?? 0) * 16;
  const lxDy = (sticks?.lyNorm ?? 0) * 16;
  const rxDx = (sticks?.rxNorm ?? 0) * 16;
  const rxDy = (sticks?.ryNorm ?? 0) * 16;

  const l2Pct = Math.round((triggers?.l2Norm ?? 0) * 100);
  const r2Pct = Math.round((triggers?.r2Norm ?? 0) * 100);
  const micMuted = micMutedProp || Boolean(inputState?.audio.micMuted);

  const accent = '#60cdff';
  const accentDark = '#04141e';

  return (
    <div
      className={`relative flex items-center justify-center ${
        compact ? 'w-full max-w-[445px]' : 'w-full max-w-[530px]'
      } mx-auto select-none`}
    >
      {/* Soft studio backlight */}
      <div
        className="absolute inset-10 rounded-full blur-3xl opacity-[0.14] pointer-events-none"
        style={{ background: 'radial-gradient(circle, #60cdff 0%, transparent 72%)' }}
      />

      {/* 1:1 coordinate system locked directly to the official Sony 861x605 orthographic front blueprint (center x = 441) */}
      <svg
        viewBox="46 22 790 554"
        className="w-full h-auto drop-shadow-[0_18px_30px_rgba(0,0,0,0.58)]"
      >
        <defs>
          {/* Matte Pearl-White Outer Shell */}
          <linearGradient id="ds1to1White" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f9fbff" />
            <stop offset="30%" stopColor="#eef2f7" />
            <stop offset="72%" stopColor="#dde3ec" />
            <stop offset="100%" stopColor="#c7d0de" />
          </linearGradient>

          {/* Left & Right Grip Volume Shading (gives authentic 3D curvature to the flat illustration) */}
          <linearGradient id="ds1to1LeftVol" x1="0%" y1="15%" x2="100%" y2="25%">
            <stop offset="0%" stopColor="#bcc6d6" stopOpacity="0.45" />
            <stop offset="36%" stopColor="#ffffff" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#dce3ee" stopOpacity="0" />
          </linearGradient>
          <linearGradient id="ds1to1RightVol" x1="100%" y1="15%" x2="0%" y2="25%">
            <stop offset="0%" stopColor="#bcc6d6" stopOpacity="0.45" />
            <stop offset="36%" stopColor="#ffffff" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#dce3ee" stopOpacity="0" />
          </linearGradient>

          {/* Glossy Piano-Black DualSense Core */}
          <linearGradient id="ds1to1Black" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#262b36" />
            <stop offset="32%" stopColor="#171b23" />
            <stop offset="72%" stopColor="#0f1218" />
            <stop offset="100%" stopColor="#0a0c11" />
          </linearGradient>

          {/* Subtle Center Bridge Highlight */}
          <radialGradient id="ds1to1BridgeGlow" cx="50%" cy="38%" r="54%">
            <stop offset="0%" stopColor="#353d4e" stopOpacity="0.48" />
            <stop offset="100%" stopColor="#10131a" stopOpacity="0" />
          </radialGradient>

          {/* Matte White Touchpad */}
          <linearGradient id="ds1to1Touchpad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#fafcff" />
            <stop offset="56%" stopColor="#edf1f7" />
            <stop offset="100%" stopColor="#dce2ec" />
          </linearGradient>
          <linearGradient id="ds1to1TouchpadActive" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#9ee4ff" />
            <stop offset="100%" stopColor="#60cdff" />
          </linearGradient>

          {/* Electric PlayStation Blue Lightbar */}
          <linearGradient id="ds1to1BlueBar" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#2563eb" />
            <stop offset="48%" stopColor="#3b82f6" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>

          {/* Translucent Pearl-Glass Face & D-Pad Buttons */}
          <linearGradient id="ds1to1GlassBtn" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="52%" stopColor="#eef2f8" />
            <stop offset="100%" stopColor="#cfd7e5" />
          </linearGradient>

          {/* Raised Matte-Black L1 / R1 Shoulder Caps */}
          <linearGradient id="ds1to1ShoulderCap" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#384050" />
            <stop offset="40%" stopColor="#1d222c" />
            <stop offset="100%" stopColor="#0f1218" />
          </linearGradient>

          {/* Stick Socket Recess */}
          <radialGradient id="ds1to1StickWell" cx="50%" cy="46%" r="55%">
            <stop offset="0%" stopColor="#07090d" />
            <stop offset="76%" stopColor="#11151d" />
            <stop offset="100%" stopColor="#2a3140" />
          </radialGradient>

          {/* Matte Textured Rubber Stick Cap */}
          <radialGradient id="ds1to1StickCap" cx="42%" cy="32%" r="62%">
            <stop offset="0%" stopColor="#464f61" />
            <stop offset="52%" stopColor="#282f3c" />
            <stop offset="100%" stopColor="#151921" />
          </radialGradient>

          {/* Concave Stick Inner Dish */}
          <radialGradient id="ds1to1StickDish" cx="54%" cy="60%" r="60%">
            <stop offset="0%" stopColor="#343c4b" />
            <stop offset="65%" stopColor="#1c212b" />
            <stop offset="100%" stopColor="#101319" />
          </radialGradient>

          {/* Trigger Pressure Fill */}
          <linearGradient id="ds1to1TrigFill" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#0078d4" />
            <stop offset="100%" stopColor="#60cdff" />
          </linearGradient>

          {/* Soft Glow */}
          <filter id="ds1to1Glow" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          {/* Subtle Button Elevation Shadow */}
          <filter id="ds1to1BtnShadow" x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="1.8" stdDeviation="1.5" floodColor="#0f1522" floodOpacity="0.28" />
          </filter>

          {/* Exact 1:1 Outer Body Silhouette Clip Path (traced pixel-for-pixel from official Sony 861x605 reference) */}
          <clipPath id="ds1to1BodyClip">
            <path
              d="M 152 106
                 C 178 96, 224 88, 260 85
                 C 272 84, 282 86, 290 89
                 Q 441 72, 592 89
                 C 600 86, 610 84, 622 85
                 C 658 88, 704 96, 730 106
                 C 752 138, 786 232, 804 344
                 C 813 406, 813 468, 796 514
                 C 785 542, 766 554, 746 554
                 L 714 560
                 C 705 557, 696 544, 686 520
                 C 668 476, 650 428, 636 408
                 C 622 390, 606 385, 582 385
                 C 548 385, 520 390, 496 388
                 L 386 388
                 C 362 390, 334 385, 300 385
                 C 276 385, 260 390, 246 408
                 C 232 428, 214 476, 196 520
                 C 186 544, 177 557, 168 560
                 L 136 554
                 C 116 554, 97 542, 86 514
                 C 69 468, 69 406, 78 344
                 C 96 232, 130 138, 152 106 Z"
            />
          </clipPath>
        </defs>

        {/* ===================== Sleek L2 / R2 & L1 / R1 Telemetry Strip ===================== */}
        <g>
          <rect
            x="152"
            y="30"
            width="98"
            height="24"
            rx="6"
            fill="#1a1e26"
            stroke={b?.l2Digital || l2Pct > 4 ? accent : 'rgba(255,255,255,0.14)'}
            strokeWidth="1.4"
          />
          <rect
            x="154"
            y="32"
            width={Math.max(0, (94 * l2Pct) / 100)}
            height="20"
            rx="4.5"
            fill="url(#ds1to1TrigFill)"
          />
          <text x="201" y="46.5" textAnchor="middle" fill="#f1f5f9" fontSize="11.5" fontWeight="600">
            L2 {l2Pct}%
          </text>

          <rect
            x="256"
            y="30"
            width="38"
            height="24"
            rx="6"
            fill={b?.l1 ? accent : '#1a1e26'}
            stroke={b?.l1 ? '#c8f0ff' : 'rgba(255,255,255,0.14)'}
            strokeWidth="1.4"
          />
          <text
            x="275"
            y="46.5"
            textAnchor="middle"
            fill={b?.l1 ? accentDark : '#9ca5b7'}
            fontSize="11.5"
            fontWeight="600"
          >
            L1
          </text>

          <rect
            x="588"
            y="30"
            width="38"
            height="24"
            rx="6"
            fill={b?.r1 ? accent : '#1a1e26'}
            stroke={b?.r1 ? '#c8f0ff' : 'rgba(255,255,255,0.14)'}
            strokeWidth="1.4"
          />
          <text
            x="607"
            y="46.5"
            textAnchor="middle"
            fill={b?.r1 ? accentDark : '#9ca5b7'}
            fontSize="11.5"
            fontWeight="600"
          >
            R1
          </text>

          <rect
            x="632"
            y="30"
            width="98"
            height="24"
            rx="6"
            fill="#1a1e26"
            stroke={b?.r2Digital || r2Pct > 4 ? accent : 'rgba(255,255,255,0.14)'}
            strokeWidth="1.4"
          />
          <rect
            x={634 + (94 - (94 * r2Pct) / 100)}
            y="32"
            width={Math.max(0, (94 * r2Pct) / 100)}
            height="20"
            rx="4.5"
            fill="url(#ds1to1TrigFill)"
          />
          <text x="681" y="46.5" textAnchor="middle" fill="#f1f5f9" fontSize="11.5" fontWeight="600">
            R2 {r2Pct}%
          </text>
        </g>

        {/* ===================== Iconic Raised Matte-Black L1 & R1 Curved Shoulder Caps ===================== */}
        {/* Exact 1:1 shape: y=69..104 rising prominently above the sloped white shoulders */}
        <g>
          <path
            d="M 162 104 C 162 93, 166 86, 178 80 C 202 70, 232 67, 254 71 C 259 72, 261 78, 261 88 L 162 105 Z"
            fill={b?.l1 ? accent : 'url(#ds1to1ShoulderCap)'}
            stroke={b?.l1 ? '#c8f0ff' : '#3a4254'}
            strokeWidth="1.2"
            filter={b?.l1 ? 'url(#ds1to1Glow)' : undefined}
          />
          {!b?.l1 && (
            <path
              d="M 176 84 C 200 74, 228 71, 252 75"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          )}

          <path
            d="M 720 104 C 720 93, 716 86, 704 80 C 680 70, 650 67, 628 71 C 623 72, 621 78, 621 88 L 720 105 Z"
            fill={b?.r1 ? accent : 'url(#ds1to1ShoulderCap)'}
            stroke={b?.r1 ? '#c8f0ff' : '#3a4254'}
            strokeWidth="1.2"
            filter={b?.r1 ? 'url(#ds1to1Glow)' : undefined}
          />
          {!b?.r1 && (
            <path
              d="M 706 84 C 682 74, 654 71, 630 75"
              fill="none"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1.4"
              strokeLinecap="round"
            />
          )}
        </g>

        {/* ===================== Main DualSense Body (Exact 1:1 Clipped Composition) ===================== */}
        <g clipPath="url(#ds1to1BodyClip)">
          {/* 1. Matte Pearl-White Full Outer Body + Inner Grip Edge */}
          <rect x="46" y="60" width="790" height="520" fill="url(#ds1to1White)" />

          {/* Subtle Left / Right Grip Cylindrical Volume Shading */}
          <rect x="46" y="60" width="240" height="520" fill="url(#ds1to1LeftVol)" />
          <rect x="596" y="60" width="240" height="520" fill="url(#ds1to1RightVol)" />

          {/* 2. Exact 1:1 Glossy Black Wishbone Core (traced to every measured dark=[L,R] pixel!) */}
          <path
            d="M 290 88
               L 592 88
               L 574 206
               C 578 234, 600 256, 619 280
               C 650 320, 678 376, 697 424
               C 716 472, 732 518, 749 555
               L 712 562
               C 695 524, 676 472, 658 430
               C 644 402, 630 390, 606 386
               L 582 387
               C 548 387, 520 392, 496 390
               L 386 390
               C 362 392, 334 387, 300 387
               L 276 386
               C 252 390, 238 402, 224 430
               C 206 472, 187 524, 170 562
               L 133 555
               C 150 518, 166 472, 185 424
               C 204 376, 232 320, 263 280
               C 282 256, 304 234, 308 206 Z"
            fill="url(#ds1to1Black)"
          />

          {/* Subtle Center Bridge Sheen */}
          <ellipse cx="441" cy="316" rx="185" ry="112" fill="url(#ds1to1BridgeGlow)" />

          {/* Crisp Specular Edge Highlight Where the White Outer Wings Meet the Black Collar */}
          <path
            d="M 308 206 C 304 234, 282 256, 263 280 C 232 320, 204 376, 185 424 C 166 472, 150 518, 134 553"
            fill="none"
            stroke="rgba(255,255,255,0.58)"
            strokeWidth="1.5"
          />
          <path
            d="M 574 206 C 578 234, 600 256, 619 280 C 650 320, 678 376, 697 424 C 716 472, 732 518, 748 553"
            fill="none"
            stroke="rgba(255,255,255,0.58)"
            strokeWidth="1.5"
          />

          {/* Subtle Inner White Rim Shadow Line Along the Lower Grip Curves */}
          <path
            d="M 171 558 C 188 520, 206 470, 225 428 C 238 402, 250 390, 272 386"
            fill="none"
            stroke="rgba(0,0,0,0.3)"
            strokeWidth="1.6"
          />
          <path
            d="M 711 558 C 694 520, 676 470, 657 428 C 644 402, 632 390, 610 386"
            fill="none"
            stroke="rgba(0,0,0,0.3)"
            strokeWidth="1.6"
          />
        </g>

        {/* Subtle Crisp Outer Rim Definition */}
        <path
          d="M 152 106
             C 178 96, 224 88, 260 85
             C 272 84, 282 86, 290 89
             Q 441 72, 592 89
             C 600 86, 610 84, 622 85
             C 658 88, 704 96, 730 106
             C 752 138, 786 232, 804 344
             C 813 406, 813 468, 796 514
             C 785 542, 766 554, 746 554
             L 714 560
             C 705 557, 696 544, 686 520
             C 668 476, 650 428, 636 408
             C 622 390, 606 385, 582 385
             C 548 385, 520 390, 496 388
             L 386 388
             C 362 390, 334 385, 300 385
             C 276 385, 260 390, 246 408
             C 232 428, 214 476, 196 520
             C 186 544, 177 557, 168 560
             L 136 554
             C 116 554, 97 542, 86 514
             C 69 468, 69 406, 78 344
             C 96 232, 130 138, 152 106 Z"
          fill="none"
          stroke="rgba(255,255,255,0.2)"
          strokeWidth="1.1"
        />

        {/* ===================== Touchpad Dark Moat + Slanted Electric Blue Lightbars ===================== */}
        <path
          d="M 289 89 L 593 89 L 571 209 C 567 230, 553 242, 530 242 L 352 242 C 329 242, 315 230, 311 209 Z"
          fill="#0b0e14"
        />

        {/* Slanted Electric PlayStation Blue Lightbars (exact 1:1 curvature into rounded bottom corners) */}
        <path
          d="M 291 95 L 312 206 C 315 222, 323 232, 336 237"
          fill="none"
          stroke="url(#ds1to1BlueBar)"
          strokeWidth="5.5"
          strokeLinecap="round"
          filter="url(#ds1to1Glow)"
        />
        <path
          d="M 591 95 L 570 206 C 567 222, 559 232, 546 237"
          fill="none"
          stroke="url(#ds1to1BlueBar)"
          strokeWidth="5.5"
          strokeLinecap="round"
          filter="url(#ds1to1Glow)"
        />
        <path d="M 291 95 L 311 204" fill="none" stroke="#bfdbfe" strokeWidth="1.7" strokeLinecap="round" />
        <path d="M 591 95 L 571 204" fill="none" stroke="#bfdbfe" strokeWidth="1.7" strokeLinecap="round" />

        {/* Matte Pearl-White Trapezoidal Touchpad (exact generous rounded bottom corners) */}
        <path
          d="M 297 87
             Q 441 72, 585 87
             L 563 203
             C 559 223, 546 234, 526 234
             L 356 234
             C 336 234, 323 223, 319 203 Z"
          fill={b?.touchpad ? 'url(#ds1to1TouchpadActive)' : 'url(#ds1to1Touchpad)'}
          stroke={b?.touchpad ? '#c8f0ff' : '#bfc7d6'}
          strokeWidth="1.1"
        />

        {/* Soft White Player-1 LED Center Glow Under Touchpad */}
        <ellipse cx="441" cy="242" rx="22" ry="3.2" fill="#93c5fd" opacity="0.58" filter="url(#ds1to1Glow)" />
        <rect x="430" y="240.5" width="22" height="2.4" rx="1.2" fill="#f8fafc" />

        {/* Live 2-Finger Touchpad Tracking Dots */}
        {touch?.map((pt, idx) =>
          pt.active ? (
            <g key={idx}>
              <circle
                cx={318 + (pt.x / 1920) * 246}
                cy={94 + (pt.y / 1080) * 130}
                r="9.5"
                fill={idx === 0 ? '#0078d4' : '#2e9e23'}
                opacity="0.9"
                filter="url(#ds1to1Glow)"
              />
              <circle
                cx={318 + (pt.x / 1920) * 246}
                cy={94 + (pt.y / 1080) * 130}
                r="4"
                fill="#ffffff"
              />
            </g>
          ) : null
        )}

        {/* ===================== Create & Options Capsules + Micro Icons ===================== */}
        {/* Create Icon (3 rays) */}
        <g stroke="#8e98ab" strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
          <line x1="259" y1="108" x2="256" y2="102" />
          <line x1="265" y1="106" x2="265" y2="99" />
          <line x1="271" y1="108" x2="274" y2="102" />
        </g>
        <rect
          x="260"
          y="113"
          width="16"
          height="33"
          rx="8"
          transform="rotate(-10 268 129.5)"
          fill={b?.create ? accent : 'url(#ds1to1GlassBtn)'}
          stroke={b?.create ? '#c8f0ff' : '#8d97aa'}
          strokeWidth="1.3"
          filter="url(#ds1to1BtnShadow)"
        />

        {/* Options Icon (3 bars) */}
        <g stroke="#8e98ab" strokeWidth="1.4" strokeLinecap="round" opacity="0.9">
          <line x1="610" y1="101" x2="622" y2="101" />
          <line x1="610" y1="104.8" x2="622" y2="104.8" />
          <line x1="610" y1="108.6" x2="622" y2="108.6" />
        </g>
        <rect
          x="606"
          y="113"
          width="16"
          height="33"
          rx="8"
          transform="rotate(10 614 129.5)"
          fill={b?.options ? accent : 'url(#ds1to1GlassBtn)'}
          stroke={b?.options ? '#c8f0ff' : '#8d97aa'}
          strokeWidth="1.3"
          filter="url(#ds1to1BtnShadow)"
        />

        {/* ===================== Exact 1:1 Translucent Crystal D-Pad (Center 211, 210) ===================== */}
        <g transform="translate(211, 210)" filter="url(#ds1to1BtnShadow)">
          {/* Up */}
          <path
            d="M -21 -53 C -21 -59, -16 -63, -10 -63 L 10 -63 C 16 -63, 21 -59, 21 -53 L 20 -25 C 19 -21, 16 -17, 11 -13 L 0 -6 L -11 -13 C -16 -17, -19 -21, -20 -25 Z"
            fill={b?.dpadUp ? accent : 'url(#ds1to1GlassBtn)'}
            stroke={b?.dpadUp ? '#c8f0ff' : '#96a1b5'}
            strokeWidth="1.5"
          />
          <polygon points="0,-46 -6,-36 6,-36" fill={b?.dpadUp ? accentDark : '#98a2b4'} />

          {/* Down */}
          <path
            d="M -21 53 C -21 59, -16 63, -10 63 L 10 63 C 16 63, 21 59, 21 53 L 20 25 C 19 21, 16 17, 11 13 L 0 6 L -11 13 C -16 17, -19 21, -20 25 Z"
            fill={b?.dpadDown ? accent : 'url(#ds1to1GlassBtn)'}
            stroke={b?.dpadDown ? '#c8f0ff' : '#96a1b5'}
            strokeWidth="1.5"
          />
          <polygon points="0,46 -6,36 6,36" fill={b?.dpadDown ? accentDark : '#98a2b4'} />

          {/* Left */}
          <path
            d="M -53 -21 C -59 -21, -63 -16, -63 -10 L -63 10 C -63 16, -59 21, -53 21 L -25 20 C -21 19, -17 16, -13 11 L -6 0 L -13 -11 C -17 -16, -21 -19, -25 -20 Z"
            fill={b?.dpadLeft ? accent : 'url(#ds1to1GlassBtn)'}
            stroke={b?.dpadLeft ? '#c8f0ff' : '#96a1b5'}
            strokeWidth="1.5"
          />
          <polygon points="-46,0 -36,-6 -36,6" fill={b?.dpadLeft ? accentDark : '#98a2b4'} />

          {/* Right */}
          <path
            d="M 53 -21 C 59 -21, 63 -16, 63 -10 L 63 10 C 63 16, 59 21, 53 21 L 25 20 C 21 19, 17 16, 13 11 L 6 0 L 13 -11 C 17 -16, 21 -19, 25 -20 Z"
            fill={b?.dpadRight ? accent : 'url(#ds1to1GlassBtn)'}
            stroke={b?.dpadRight ? '#c8f0ff' : '#96a1b5'}
            strokeWidth="1.5"
          />
          <polygon points="46,0 36,-6 36,6" fill={b?.dpadRight ? accentDark : '#98a2b4'} />
        </g>

        {/* ===================== Exact 1:1 Translucent Crystal Face Buttons (Center 671, 210) ===================== */}
        <g transform="translate(671, 210)" filter="url(#ds1to1BtnShadow)">
          {/* Triangle */}
          <circle
            cx="0"
            cy="-55"
            r="24"
            fill={b?.triangle ? '#6ccb5f' : 'url(#ds1to1GlassBtn)'}
            stroke={b?.triangle ? '#b7f5ad' : '#949fb3'}
            strokeWidth="1.6"
          />
          <circle cx="0" cy="-55" r="20" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1" />
          <polygon
            points="0,-67 -11.5,-47.5 11.5,-47.5"
            fill="none"
            stroke={b?.triangle ? '#04140a' : '#747f92'}
            strokeWidth="2.1"
            strokeLinejoin="round"
          />

          {/* Cross */}
          <circle
            cx="0"
            cy="55"
            r="24"
            fill={b?.cross ? accent : 'url(#ds1to1GlassBtn)'}
            stroke={b?.cross ? '#c8f0ff' : '#949fb3'}
            strokeWidth="1.6"
          />
          <circle cx="0" cy="55" r="20" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1" />
          <path
            d="M -9.8 45.2 L 9.8 64.8 M 9.8 45.2 L -9.8 64.8"
            stroke={b?.cross ? accentDark : '#747f92'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />

          {/* Square */}
          <circle
            cx="-55"
            cy="0"
            r="24"
            fill={b?.square ? '#d884ff' : 'url(#ds1to1GlassBtn)'}
            stroke={b?.square ? '#f3d0ff' : '#949fb3'}
            strokeWidth="1.6"
          />
          <circle cx="-55" cy="0" r="20" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1" />
          <rect
            x="-65"
            y="-10"
            width="20"
            height="20"
            rx="1.5"
            fill="none"
            stroke={b?.square ? '#1c0524' : '#747f92'}
            strokeWidth="2.1"
          />

          {/* Circle */}
          <circle
            cx="55"
            cy="0"
            r="24"
            fill={b?.circle ? '#ff7b8a' : 'url(#ds1to1GlassBtn)'}
            stroke={b?.circle ? '#ffc4cc' : '#949fb3'}
            strokeWidth="1.6"
          />
          <circle cx="55" cy="0" r="20" fill="none" stroke="rgba(255,255,255,0.68)" strokeWidth="1" />
          <circle
            cx="55"
            cy="0"
            r="11"
            fill="none"
            stroke={b?.circle ? '#210409' : '#747f92'}
            strokeWidth="2.1"
          />
        </g>

        {/* ===================== Center Bridge: 5+4 Speaker Holes, PS Emblem, Mute Pill + Mic Icon ===================== */}
        {/* Exact 5-over-4 speaker grille perforations */}
        <g fill="#06080c" stroke="rgba(255,255,255,0.08)" strokeWidth="0.6">
          {[-24, -12, 0, 12, 24].map((dx) => (
            <circle key={`t-${dx}`} cx={441 + dx} cy={257} r="3.2" />
          ))}
          {[-18, -6, 6, 18].map((dx) => (
            <circle key={`b-${dx}`} cx={441 + dx} cy={269} r="3.2" />
          ))}
        </g>

        {/* Sculpted PlayStation Emblem Button */}
        <g transform="translate(441, 309) scale(1.36)">
          {b?.ps && (
            <circle
              cx="0"
              cy="0"
              r="18"
              fill="rgba(96,205,255,0.22)"
              stroke={accent}
              strokeWidth="1.5"
              filter="url(#ds1to1Glow)"
            />
          )}
          <path
            d="M -2.2 -10 L -2.2 9 L 1.8 10.4 L 1.8 -5.4 C 4.2 -6.0, 5.6 -4.8, 5.6 -2.6 C 5.6 -0.4, 4.1 0.5, 2.4 0.1 L 2.4 3.4 C 6.6 4.4, 9.2 1.9, 9.2 -2.7 C 9.2 -7.6, 5.5 -11.0, -2.2 -10 Z"
            fill={b?.ps ? accent : '#242a37'}
            stroke={b?.ps ? '#c8f0ff' : '#535e75'}
            strokeWidth="0.8"
          />
          <path
            d="M -11 5.8 C -12.3 5.1, -12.2 3.6, -9.8 2.9 L -3.7 1.0 L -3.7 3.9 L -8.0 5.3 C -8.8 5.6, -8.7 6.2, -7.7 6.4 C -6.7 6.6, -5.5 6.4, -3.7 5.8 L -3.7 8.4 C -6.8 9.2, -9.6 8.8, -11 5.8 Z"
            fill={b?.ps ? accent : '#242a37'}
            stroke={b?.ps ? '#c8f0ff' : '#535e75'}
            strokeWidth="0.8"
          />
          <path
            d="M 11 5.1 C 12.3 5.9, 12.0 7.4, 9.6 8.2 L 3.3 10.2 L 3.3 7.3 L 7.8 5.9 C 8.6 5.6, 8.6 5.0, 7.6 4.8 C 6.6 4.6, 5.3 4.8, 3.3 5.5 L 3.3 2.9 C 6.4 2.0, 9.4 2.5, 11 5.1 Z"
            fill={b?.ps ? accent : '#242a37'}
            stroke={b?.ps ? '#c8f0ff' : '#535e75'}
            strokeWidth="0.8"
          />
        </g>

        {/* Mic Mute Pill Button (lights authentic Sony Orange when muted or pressed!) */}
        <rect
          x="424"
          y="348"
          width="34"
          height="10"
          rx="5"
          fill={b?.mute || micMuted ? '#f97316' : '#252b36'}
          stroke={b?.mute || micMuted ? '#fed7aa' : '#4a5468'}
          strokeWidth="1.2"
          filter={b?.mute || micMuted ? 'url(#ds1to1Glow)' : undefined}
        />

        {/* Delicate Mic-Off Icon Below Mute Pill */}
        <g transform="translate(441, 369)" stroke={micMuted ? '#fb923c' : '#5c667a'} strokeWidth="1.2" fill="none" strokeLinecap="round">
          <rect x="-2.2" y="-4.5" width="4.4" height="6.5" rx="2.2" />
          <path d="M -4.2 0.2 C -4.2 2.8, -2.2 4.2, 0 4.2 C 2.2 4.2, 4.2 2.8, 4.2 0.2" />
          <line x1="0" y1="4.2" x2="0" y2="6.2" />
          <line x1="-4.5" y1="-4.5" x2="4.5" y2="4.5" />
        </g>

        {/* Center Pinhole Mic Slot */}
        <rect x="436" y="381" width="10" height="3" rx="1.5" fill="#07090d" />

        {/* ===================== Exact 1:1 Concave Analog Sticks (Centers 322,311 & 560,311) ===================== */}
        {/* Left Analog Stick (L3) */}
        <g transform="translate(322, 311)">
          <circle cx="0" cy="0" r="54" fill="url(#ds1to1StickWell)" stroke="#2c3342" strokeWidth="1.8" />
          <circle cx="0" cy="0" r="47" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1.2" />
          <g transform={`translate(${lxDx}, ${lxDy})`}>
            <circle
              cx="0"
              cy="0"
              r="40"
              fill="url(#ds1to1StickCap)"
              stroke={b?.l3 ? accent : '#4b5568'}
              strokeWidth={b?.l3 ? 3 : 2}
              filter={b?.l3 ? 'url(#ds1to1Glow)' : undefined}
            />
            <circle
              cx="0"
              cy="0"
              r="34"
              fill="none"
              stroke={b?.l3 ? '#bae6fd' : 'rgba(255,255,255,0.14)'}
              strokeWidth="2"
              strokeDasharray="2.8 2.8"
            />
            <circle
              cx="0"
              cy="0"
              r="25"
              fill={b?.l3 ? '#0078d4' : 'url(#ds1to1StickDish)'}
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="1.2"
            />
            {b?.l3 && (
              <text x="0" y="4.5" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="700">
                L3
              </text>
            )}
          </g>
        </g>

        {/* Right Analog Stick (R3) */}
        <g transform="translate(560, 311)">
          <circle cx="0" cy="0" r="54" fill="url(#ds1to1StickWell)" stroke="#2c3342" strokeWidth="1.8" />
          <circle cx="0" cy="0" r="47" fill="none" stroke="rgba(255,255,255,0.05)" strokeWidth="1.2" />
          <g transform={`translate(${rxDx}, ${rxDy})`}>
            <circle
              cx="0"
              cy="0"
              r="40"
              fill="url(#ds1to1StickCap)"
              stroke={b?.r3 ? accent : '#4b5568'}
              strokeWidth={b?.r3 ? 3 : 2}
              filter={b?.r3 ? 'url(#ds1to1Glow)' : undefined}
            />
            <circle
              cx="0"
              cy="0"
              r="34"
              fill="none"
              stroke={b?.r3 ? '#bae6fd' : 'rgba(255,255,255,0.14)'}
              strokeWidth="2"
              strokeDasharray="2.8 2.8"
            />
            <circle
              cx="0"
              cy="0"
              r="25"
              fill={b?.r3 ? '#0078d4' : 'url(#ds1to1StickDish)'}
              stroke="rgba(255,255,255,0.07)"
              strokeWidth="1.2"
            />
            {b?.r3 && (
              <text x="0" y="4.5" textAnchor="middle" fill="#ffffff" fontSize="13" fontWeight="700">
                R3
              </text>
            )}
          </g>
        </g>
      </svg>
    </div>
  );
});
