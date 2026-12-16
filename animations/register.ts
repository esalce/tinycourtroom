"use client";

import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { SplitText } from "gsap/SplitText";
import { ScrambleTextPlugin } from "gsap/ScrambleTextPlugin";
import { Physics2DPlugin } from "gsap/Physics2DPlugin";
import { CustomEase } from "gsap/CustomEase";
import { CustomWiggle } from "gsap/CustomWiggle";
import { CustomBounce } from "gsap/CustomBounce";

// Register once, at module level.
gsap.registerPlugin(useGSAP, SplitText, ScrambleTextPlugin, Physics2DPlugin, CustomEase, CustomWiggle, CustomBounce);

let eased = false;
if (!eased && typeof window !== "undefined") {
  CustomWiggle.create("shake", { wiggles: 9, type: "easeOut" });
  CustomWiggle.create("jolt", { wiggles: 4, type: "easeOut" });
  CustomBounce.create("wigDrop", { strength: 0.55, squash: 2.5 });
  CustomBounce.create("winnerBounce", { strength: 0.7, squash: 2 });
  eased = true;
}

export { gsap, useGSAP, SplitText };

/** Shared query helper type: selector scoped to the courtroom root. */
export type Q = (selector: string) => Element[];
