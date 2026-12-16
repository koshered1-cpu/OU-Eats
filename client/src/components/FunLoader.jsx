import React, { useEffect, useRef } from 'react';
import gsap, { TweenMax, TimelineMax, Linear } from 'gsap';

const FunLoader = ({ label = 'Loading OU Eats Israel...' }) => {
  const containerRef = useRef(null);

  useEffect(() => {
    let isMounted = true;
    let cornTween = null;

    const ctx = gsap.context(() => {
      TweenMax.to('#Wave', 0.1, { x: -21, repeat: -1, ease: Linear.easeNone });
      TweenMax.to('#PearRope, #CupRope', 0.08, {
        rotation: 0.8,
        transformOrigin: 'right bottom',
        yoyo: true,
        repeat: -1
      });
      TweenMax.to('#BucketRope', 0.08, {
        rotation: -0.8,
        transformOrigin: 'right bottom',
        yoyo: true,
        repeat: -1
      });

      // Pear
      TweenMax.to('#Pear', 0.08, { y: '-=1px', yoyo: true, repeat: -1, ease: Linear.easeNone });
      TweenMax.to('#PearLeaf', 0.08, {
        rotation: 10,
        transformOrigin: 'right center',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#PearHandLeft, #PearHAndRight', 0.08, {
        rotation: -2,
        transformOrigin: 'left center',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#PearHandle, #PearHandle2, #PearHandle3', 0.08, {
        y: '-=2px',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.staggerTo(
        '#PearLegLeft, #PearLegRight',
        0.08,
        { y: '-=1px', yoyo: true, repeat: -1, delay: 0.04, ease: Linear.easeNone },
        0.08
      );

      // Pear Face & Wave
      const pearFace = new TimelineMax({ repeat: -1, repeatDelay: 5 });
      pearFace
        .to('#PearFaceEl', 0.3, { x: '-=12px' }, 2)
        .set('#PearHandHello', { autoAlpha: 1 })
        .set('#PearHandLeft', { autoAlpha: 0, x: 0 })
        .fromTo(
          '#PearHandWave',
          0.2,
          { transformOrigin: '11px 27px', rotation: -91 },
          { rotation: -40, ease: Linear.easeNone }
        )
        .to(
          '#PearHandWave',
          0.1,
          { transformOrigin: '11px 27px', rotation: 12, ease: Linear.easeNone, yoyo: true, repeat: 17 },
          2.6
        )
        .to(
          '#Hand',
          0.1,
          { transformOrigin: '7px 10px', rotation: 60, ease: Linear.easeNone, yoyo: true, repeat: 17 },
          2.6
        )
        .set('#PearHandHello', { autoAlpha: 0 })
        .set('#PearHandLeft', { autoAlpha: 1 })
        .to('#PearFaceEl', 0.3, { x: '+=12px' }, 6);

      // Cup
      TweenMax.to('#Cup', 0.08, { y: '-=1px', yoyo: true, repeat: -1, ease: Linear.easeNone });
      TweenMax.fromTo(
        '#StrawH',
        0.08,
        { rotation: 10 },
        { rotation: 0, transformOrigin: 'left center', yoyo: true, repeat: -1, ease: Linear.easeNone }
      );
      TweenMax.to('#CupHandLeft, #CupHandRight', 0.08, {
        rotation: -2,
        transformOrigin: 'left center',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#CupHandle, #CupHandle2, #CupHandle3', 0.08, {
        y: '-=2px',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.staggerTo(
        '#CupLegLeft, #CupLegRight',
        0.08,
        { y: '-=1px', yoyo: true, repeat: -1, delay: 0.04, ease: Linear.easeNone },
        0.08
      );
      TweenMax.to('#CupJuiceEl', 0.2, { x: -56, yoyo: true, repeat: -1 });
      TweenMax.to('#Fruit1, #Fruit3', 5, {
        rotation: -360,
        transformOrigin: 'center center',
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#Fruit2', 5, {
        rotation: 360,
        transformOrigin: 'center center',
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#Berry1', 3, { y: -3, x: -6, yoyo: true, repeat: -1, ease: Linear.easeNone });
      TweenMax.to('#Berry2', 3, { x: 6, yoyo: true, repeat: -1, ease: Linear.easeNone });
      TweenMax.to('#Berry3', 3, { y: -4, yoyo: true, repeat: -1, ease: Linear.easeNone });

      // Bucket
      TweenMax.to('#Bucket', 0.08, { y: '+=1px', yoyo: true, repeat: -1, ease: Linear.easeNone });
      TweenMax.to('#BucketFeet', 0.08, { y: '-=2px', yoyo: true, repeat: -1, ease: Linear.easeNone });
      TweenMax.to('#Popcorn path:nth-child(2n+1)', 0.08, {
        y: '+=1px',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#Popcorn path:nth-child(2n)', 0.08, {
        y: '-=3px',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#BucketHandLeft, #BucketHandRight', 0.08, {
        rotation: 3,
        transformOrigin: 'left center',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });
      TweenMax.to('#BucketHandle, #BucketHandle2, #BucketHandle3', 0.08, {
        y: '+=2px',
        yoyo: true,
        repeat: -1,
        ease: Linear.easeNone
      });

      // Eyes Blinking
      const eyes = new TimelineMax({ repeat: -1, repeatDelay: 3 });
      eyes
        .to('#BucketEyeLeft, #BucketEyeRight', 0.04, {
          scaleY: 0.2,
          yoyo: true,
          repeat: 1,
          repeatDelay: 0.04,
          transformOrigin: 'center'
        })
        .to(
          '#CupEyeLeft, #CupEyeRight',
          0.04,
          { scaleY: 0.2, yoyo: true, repeat: 1, repeatDelay: 0.04, transformOrigin: 'center', delay: 1 }
        )
        .to(
          '#PearEyeLeft, #PearEyeRight',
          0.04,
          { scaleY: 0.2, yoyo: true, repeat: 1, repeatDelay: 0.04, transformOrigin: 'center', delay: 1.8 }
        );

      // Flying Corn
      function throwCorn() {
        if (!isMounted) return;
        cornTween = TweenMax.fromTo(
          '#CornFly',
          0.2,
          { x: 0, rotation: Math.random() * 360 + 1, transformOrigin: 'center' },
          { x: -250, onComplete: throwCorn, delay: 0.2 }
        );
      }
      throwCorn();
    }, containerRef);

    return () => {
      isMounted = false;
      if (cornTween) cornTween.kill();
      ctx.revert();
    };
  }, []);

  return (
    <div ref={containerRef} className="flex flex-col items-center justify-center py-10 px-4 select-none">
      <svg viewBox="0 0 420 180" className="w-full max-w-md h-44 overflow-visible" aria-hidden="true">
        {/* Ropes */}
        <line id="PearRope" x1="110" y1="138" x2="185" y2="138" stroke="#94a3b8" strokeWidth="3" />
        <line id="CupRope" x1="225" y1="138" x2="295" y2="138" stroke="#94a3b8" strokeWidth="3" />
        <line id="BucketRope" x1="295" y1="138" x2="345" y2="138" stroke="#94a3b8" strokeWidth="3" />

        {/* Flying Popcorn */}
        <circle id="CornFly" cx="315" cy="52" r="5" fill="#fde047" stroke="#eab308" strokeWidth="1.5" />

        {/* PEAR CHARACTER */}
        <g id="Pear">
          <path id="PearLeaf" d="M90 36 C76 26, 72 38, 88 42 Z" fill="#16a34a" />
          <path
            d="M90 42 C72 42, 62 76, 62 104 C62 128, 76 140, 92 140 C108 140, 122 128, 122 104 C122 76, 112 42, 90 42 Z"
            fill="#a3e635"
            stroke="#4d7c0f"
            strokeWidth="2.5"
          />
          <g id="PearFaceEl">
            <circle id="PearEyeLeft" cx="84" cy="88" r="3" fill="#1e293b" />
            <circle id="PearEyeRight" cx="100" cy="88" r="3" fill="#1e293b" />
            <path d="M86 98 Q92 104 98 98" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
          </g>
          <path id="PearHandLeft" d="M64 96 L48 106" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
          <path id="PearHAndRight" d="M120 96 L136 106" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
          <g id="PearHandHello" style={{ opacity: 0, visibility: 'hidden' }}>
            <g id="PearHandWave">
              <line x1="64" y1="92" x2="48" y2="74" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
              <circle id="Hand" cx="46" cy="72" r="4" fill="#a3e635" stroke="#4d7c0f" strokeWidth="2" />
            </g>
          </g>
          <g id="PearHandle">
            <circle id="PearHandle2" cx="136" cy="106" r="3" fill="#4d7c0f" />
            <circle id="PearHandle3" cx="48" cy="106" r="3" fill="#4d7c0f" />
          </g>
          <line id="PearLegLeft" x1="82" y1="140" x2="82" y2="152" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
          <line id="PearLegRight" x1="102" y1="140" x2="102" y2="152" stroke="#4d7c0f" strokeWidth="3" strokeLinecap="round" />
        </g>

        {/* SMOOTHIE CUP CHARACTER */}
        <g id="Cup">
          <path id="StrawH" d="M206 54 L220 26 L232 24" stroke="#ef4444" strokeWidth="4" fill="none" strokeLinecap="round" />
          <polygon points="182,56 230,56 222,138 190,138" fill="#fef3c7" stroke="#d97706" strokeWidth="2.5" />
          <g id="CupJuiceEl">
            <rect x="188" y="84" width="36" height="50" rx="4" fill="#fb923c" opacity="0.7" />
          </g>
          <circle id="Fruit1" cx="196" cy="112" r="5" fill="#facc15" />
          <circle id="Fruit2" cx="214" cy="116" r="5" fill="#4ade80" />
          <circle id="Fruit3" cx="205" cy="124" r="4" fill="#f87171" />
          <circle id="Berry1" cx="195" cy="96" r="2.5" fill="#7c3aed" />
          <circle id="Berry2" cx="215" cy="98" r="2.5" fill="#7c3aed" />
          <circle id="Berry3" cx="205" cy="92" r="2.5" fill="#7c3aed" />
          <circle id="CupEyeLeft" cx="199" cy="76" r="3" fill="#1e293b" />
          <circle id="CupEyeRight" cx="213" cy="76" r="3" fill="#1e293b" />
          <path d="M201 84 Q206 89 211 84" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
          <line id="CupHandLeft" x1="184" y1="92" x2="168" y2="102" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
          <line id="CupHandRight" x1="228" y1="92" x2="244" y2="102" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
          <g id="CupHandle">
            <circle id="CupHandle2" cx="168" cy="102" r="3" fill="#d97706" />
            <circle id="CupHandle3" cx="244" cy="102" r="3" fill="#d97706" />
          </g>
          <line id="CupLegLeft" x1="198" y1="138" x2="198" y2="152" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
          <line id="CupLegRight" x1="214" y1="138" x2="214" y2="152" stroke="#d97706" strokeWidth="3" strokeLinecap="round" />
        </g>

        {/* POPCORN BUCKET CHARACTER */}
        <g id="Bucket">
          <g id="Popcorn">
            <path d="M294 64 C290 52, 304 48, 308 58 C314 48, 328 50, 326 62 C336 56, 344 64, 336 72 Z" fill="#fef08a" stroke="#ca8a04" strokeWidth="2" />
            <path d="M302 60 C304 48, 318 46, 322 58 Z" fill="#fde047" stroke="#ca8a04" strokeWidth="1.5" />
          </g>
          <polygon points="292,68 340,68 332,138 300,138" fill="#ef4444" stroke="#991b1b" strokeWidth="2.5" />
          <line x1="306" y1="68" x2="309" y2="138" stroke="#ffffff" strokeWidth="4" />
          <line x1="326" y1="68" x2="323" y2="138" stroke="#ffffff" strokeWidth="4" />
          <circle id="BucketEyeLeft" cx="310" cy="96" r="3" fill="#1e293b" />
          <circle id="BucketEyeRight" cx="322" cy="96" r="3" fill="#1e293b" />
          <path d="M311 104 Q316 109 321 104" stroke="#1e293b" strokeWidth="2" fill="none" strokeLinecap="round" />
          <line id="BucketHandLeft" x1="294" y1="98" x2="278" y2="108" stroke="#991b1b" strokeWidth="3" strokeLinecap="round" />
          <line id="BucketHandRight" x1="338" y1="98" x2="354" y2="108" stroke="#991b1b" strokeWidth="3" strokeLinecap="round" />
          <g id="BucketHandle">
            <circle id="BucketHandle2" cx="278" cy="108" r="3" fill="#991b1b" />
            <circle id="BucketHandle3" cx="354" cy="108" r="3" fill="#991b1b" />
          </g>
          <g id="BucketFeet">
            <line x1="308" y1="138" x2="308" y2="152" stroke="#991b1b" strokeWidth="3" strokeLinecap="round" />
            <line x1="324" y1="138" x2="324" y2="152" stroke="#991b1b" strokeWidth="3" strokeLinecap="round" />
          </g>
        </g>

        {/* Wave */}
        <path
          id="Wave"
          d="M0 156 Q 21 148, 42 156 T 84 156 T 126 156 T 168 156 T 210 156 T 252 156 T 294 156 T 336 156 T 378 156 T 420 156 T 462 156"
          fill="none"
          stroke="#16a34a"
          strokeWidth="3"
        />
      </svg>

      {label && <p className="text-sm font-bold text-green-800 mt-2 tracking-wide">{label}</p>}
    </div>
  );
};

export default FunLoader;
