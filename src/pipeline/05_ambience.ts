import {
  AmbienceArtifact,
  NormalizedScriptArtifact,
  ProviderAdapters,
  SceneAmbience,
} from '../schemas/types.js';

interface BiomeTemplate {
  settingLabel: string;
  fgProps: string[];
  fgMotion: string[];
  mgProps: string[];
  mgArch: string[];
  mgTextures: string[];
  mgExtras: string[];
  bgLightTemp: string;
  bgTime: string;
  bgWeather: string;
  bgSky: string;
  bgHaze: string;
  roomTone: string;
  foley: string[];
  duckMood: string;
}

function selectBiome(keywords: string[]): BiomeTemplate {
  const has = (list: string[]) => keywords.some((k) => list.includes(k));
  if (has(['snow', 'barf', 'kashmir', 'gulmarg', 'mountain', 'pine'])) {
    return {
      settingLabel: 'High-altitude Himalayan snow pass',
      fgProps: ['frost-rimmed windshield corner', 'snow-laden pine needles sweeping frame edge'],
      fgMotion: ['drifting wind-blown snow flurries', 'soft headlight dust motes in cold air'],
      mgProps: ['wooden mile markers', 'compacted tyre ruts', 'stacked stone parapet wall'],
      mgArch: ['weathered timber guardrails', 'distant slate-roofed mountain hut'],
      mgTextures: ['granular crusted snow with micro-bumps', 'wet brushed steel and cold frosted glass'],
      mgExtras: ['far snow-dusted cedar silhouettes', 'swaying roadside prayer flags'],
      bgLightTemp: '3400K warm low-angle key vs 7500K glacial blue shadows',
      bgTime: 'early golden sunrise',
      bgWeather: 'light intermittent snowfall with crisp gusting wind',
      bgSky: 'deep cobalt zenith grading through dusty rose to warm peach horizon',
      bgHaze: 'layered valley mist separating foreground, midground pines, and distant peaks',
      roomTone: 'continuous alpine wind hiss with muffled diesel cabin rumble',
      foley: ['tyre crunch on packed ice', 'low suspension creak', 'distant pine wind gust'],
      duckMood: 'minimal suspenseful cello drone + soft pulse',
    };
  }
  if (has(['varanasi', 'ghat', 'ganga', 'river', 'boat', 'naav', 'diya', 'temple', 'aarti'])) {
    return {
      settingLabel: 'Ancient sandstone riverfront ghat at dawn',
      fgProps: ['floating marigold petals', 'soft-focus clay diya flame in lower edge', 'oar blade tip'],
      fgMotion: ['rippling specular light reflections', 'drifting incense smoke wisps'],
      mgProps: ['weathered brass lanterns', 'tied mooring ropes', 'stone steps descending into water'],
      mgArch: ['tiered sandstone ghats', 'carved archways and shuttered riverfront balconies'],
      mgTextures: ['damp mossy sandstone blocks', 'hand-planked teak wood glistening with spray'],
      mgExtras: ['distant silhouetted pilgrims on upper steps', 'two moored wooden rowboats bobbing gently'],
      bgLightTemp: '2900K warm diya & sunrise amber vs 6800K indigo river shadow',
      bgTime: 'blue hour transitioning into golden dawn',
      bgWeather: 'calm misty river morning',
      bgSky: 'muted slate-blue upper sky melting into pale apricot horizon',
      bgHaze: 'thick low river fog softening distant temple spires',
      roomTone: 'gentle river water lapping hull with faint distant temple bells',
      foley: ['rhythmic wooden oar dip', 'soft brass ghanti chime', 'water droplet splash'],
      duckMood: 'warm acoustic tanpura + sparse ambient flute',
    };
  }
  return {
    settingLabel: 'Bustling Indian urban street corridor',
    fgProps: ['out-of-focus brass tea glass/side mirror edge', 'blurred passing headlight bokeh'],
    fgMotion: ['rising steam curls', 'warm dust motes illuminated by streetlamps', 'rain streak reflections'],
    mgProps: ['painted shop awnings', 'stacked steel canisters', 'wet asphalt zebra stripes'],
    mgArch: ['weathered concrete balconies', 'corrugated shutters', 'layered hand-painted signboards'],
    mgTextures: ['worn aggregate asphalt with damp specular patches', 'peeling pastel plaster with rain streaks'],
    mgExtras: ['blurred background commuters', 'parked two-wheelers along curb', 'distant glowing autos'],
    bgLightTemp: '3200K sodium/tungsten shopfront glow vs 6500K dusk cobalt sky',
    bgTime: 'humid dusk / evening rush',
    bgWeather: 'clear humid twilight with damp street surfaces',
    bgSky: 'indigo-violet zenith warming to amber-orange along the skyline',
    bgHaze: 'urban sodium haze layering mid and far apartment silhouettes',
    roomTone: 'steady distant city traffic bed with soft cafe/street murmur',
    foley: ['soft distant auto horn', 'ceramic cup clink', 'tyre roll on damp asphalt'],
    duckMood: 'modern lo-fi ambient beat with soft Rhodes keys',
  };
}

export async function runAmbienceStage(
  runId: string,
  script: NormalizedScriptArtifact,
  providers: ProviderAdapters,
) {
  return providers.llm.generateStructured<AmbienceArtifact>('05_ambience', {script}, () => {
    const biome = selectBiome(script.setting_keywords);
    const scenes: SceneAmbience[] = script.beats.map((beat, idx) => {
      const scene_id = `scene_${String(idx + 1).padStart(2, '0')}`;
      const foleySound = biome.foley[idx % biome.foley.length];
      const foley_cues = [
        {at_offset_sec: 0.15, sound: foleySound, intensity_db: -14},
        {at_offset_sec: Number(Math.max(0.8, beat.estimated_duration_sec * 0.6).toFixed(2)), sound: biome.foley[(idx + 1) % biome.foley.length], intensity_db: -18},
      ];
      const envPrompt =
        `${biome.settingLabel} (${beat.emotion} mood): ` +
        `FG ${biome.fgProps.join(', ')} with ${biome.fgMotion.join(' & ')}; ` +
        `MG ${biome.mgArch.join(', ')}, ${biome.mgTextures.join(', ')}; ` +
        `BG ${biome.bgTime}, ${biome.bgLightTemp}, ${biome.bgHaze}`;

      return {
        scene_id,
        beat_id: beat.beat_id,
        setting: biome.settingLabel,
        foreground: {
          framing_props: biome.fgProps,
          depth_of_field: idx === 0 ? 'shallow f/2.0 bokeh framing the hero' : 'moderate f/4.0 keeping subject crisp with soft foreground edge',
          subtle_motion: biome.fgMotion,
        },
        midground: {
          secondary_props: biome.mgProps,
          architectural_details: biome.mgArch,
          era_textures: biome.mgTextures,
          background_extras: biome.mgExtras,
        },
        background: {
          lighting_temp: biome.bgLightTemp,
          time_of_day: biome.bgTime,
          weather: biome.bgWeather,
          sky_horizon: biome.bgSky,
          atmospheric_haze: biome.bgHaze,
        },
        soundscape: {
          room_tone_bed: biome.roomTone,
          foley_cues,
          music_ducking: {
            duck_db: -16,
            attack_ms: 150,
            release_ms: 600,
            mood: biome.duckMood,
          },
        },
        environment_prompt_fragment: envPrompt,
      };
    });

    return {
      schema_version: '1.0',
      run_id: runId,
      scenes,
    };
  });
}
