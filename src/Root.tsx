import React from 'react';
import {Composition} from 'remotion';
import {StoryVideo} from './core/StoryScene';
import jeepStory from '../stories/kashmir-jeep/story.json';
import boatStory from '../stories/river-boat/story.json';
import {Story} from './core/types';

const jeep = jeepStory as unknown as Story;
const boat = boatStory as unknown as Story;
const frames = (s: Story) => Math.round(s.scenes.reduce((a, sc) => a + sc.durationSec, 0) * s.meta.fps);

export const Root: React.FC = () => (
  <>
    <Composition id="KashmirJeep" component={StoryVideo} defaultProps={{story: jeep}}
      durationInFrames={frames(jeep)} fps={jeep.meta.fps} width={1080} height={1920} />
    <Composition id="RiverBoat" component={StoryVideo} defaultProps={{story: boat}}
      durationInFrames={frames(boat)} fps={boat.meta.fps} width={1080} height={1920} />
  </>
);
