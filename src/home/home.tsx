"use client";
import { Hero } from "./hero";
import { Objects } from "./objects";
import { Scan } from "./scan";
import { Sizes } from "./sizes";
import { Started } from "./started";
import { useWork } from "./work";
import "./home.css";

export function Home() {
  const work = useWork();
  return (
    <>
      <Hero work={work} />
      <Objects work={work} />
      <Scan />
      <Started work={work} />
      <Sizes work={work} />
    </>
  );
}
