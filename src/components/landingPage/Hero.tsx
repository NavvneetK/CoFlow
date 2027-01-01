import { FaLocationArrow } from "react-icons/fa6";
import { SignedOut, SignInButton } from "@clerk/nextjs";
import MagicButton from './MagicButton'
import { TextGenerateEffect } from './TextGenerateEffect';

const Hero = () => {
  return (
    <div className="relative isolate py-20 text-center">
      {/**
       *  UI: Spotlights
       *  Link: https://ui.aceternity.com/components/spotlight
       */}
      {/* <div>
        <Spotlight
          className="-top-40 -left-10 md:-left-32 md:-top-20 h-screen"
          fill="white"
        />
        <Spotlight
          className="h-[80vh] w-[50vw] top-10 left-full"
          fill="purple"
        />
        <Spotlight className="left-80 top-28 h-[80vh] w-[50vw]" fill="blue" />
      </div> */}

      {/**
       *  UI: grid
       *  change bg color to bg-black-100 and reduce grid color from
       *  0.2 to 0.03
       */}
      <div
        className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(ellipse_at_center,rgba(124,83,218,0.17),transparent_68%)]"
      >
        {/* Radial gradient for the container to give a faded look */}
        <div
          // chnage the bg to bg-black-100, so it matches the bg color and will blend in
          className="absolute pointer-events-none inset-0 flex items-center justify-center bg-black-100
          [mask-image:radial-gradient(ellipse_at_center,transparent_20%,black)]"
        />
      </div>

      <div className="flex justify-center relative my-20 z-10">
        <div className="max-w-[89vw] md:max-w-2xl lg:max-w-[60vw] flex flex-col items-center justify-center">
          <p className="uppercase tracking-widest text-xs text-center text-blue-100 max-w-80">
            Welcome to CoFlow
          </p>

          {/**
           *  Link: https://ui.aceternity.com/components/text-generate-effect
           *
           *  change md:text-6xl, add more responsive code
           */}
          <TextGenerateEffect
            words="Transforming Documents into Shared Workspaces Instantly"
            className="text-center text-[40px] md:text-5xl lg:text-6xl"
          />

          <p className="text-center md:tracking-wider text-blue-100 mb-4 text-xs md:text-lg lg:text-xl">
            Type. Sync. Share. Repeat — without friction
          </p>

          <SignedOut>
    <SignInButton mode="redirect" forceRedirectUrl="/home">
      <MagicButton
  title="Get Started"
  icon={<FaLocationArrow className="text-white size-4" />}
  position="right"
/>
    </SignInButton>
  </SignedOut>
  {/* can add arrow besides text in button */}
        </div>
      </div>
    </div>
  );
};

export default Hero;
