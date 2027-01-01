import React from 'react';
import {Composition} from 'remotion';
import {StoryVideo} from './core/StoryScene';
import {Story} from './core/types';
import mountain from '../stories/mountain-jeep/story.json';
import river from '../stories/river-boat/story.json';
import city from '../stories/city-road/story.json';
import night from '../stories/night-bazaar/story.json'; // v27 different story
import director from '../stories/director-30s/story.json'; // v59 director plan

// One generic composition: any story renders via --props=<story.json>.
// Named compositions are conveniences for the three proof stories.
const frames = (s: Story) => Math.round(s.scenes.reduce((a, sc) => a + sc.durationSec, 0) * s.meta.fps);
const comp = (id: string, story: unknown) => {
  const s = story as Story;
  return <Composition id={id} component={StoryVideo} defaultProps={{story: s}}
    durationInFrames={frames(s)} fps={s.meta.fps} width={s.meta.width} height={s.meta.height}
    calculateMetadata={({props}) => ({durationInFrames: frames(props.story),
      fps: props.story.meta.fps, width: props.story.meta.width, height: props.story.meta.height})} />;
};
export const Root: React.FC = () => (
  <>
    {comp('Story', mountain)}
    {comp('MountainJeep', mountain)}
    {comp('RiverBoat', river)}
    {comp('CityRoad', city)}
    {comp('NightBazaar', night)}
    {comp('Director30s', director)}
  </>
);
