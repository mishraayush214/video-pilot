import {Config} from '@remotion/cli/config';

// 3D software-GL renders: one WebGL context at a time, PNG frames.
Config.setConcurrency(1);
Config.setVideoImageFormat('png');
