// Everything you're likely to want to change is here.
const CONFIG = {
  name: 'other half',

  // From your Supabase project (see README). Use the publishable key, which is
  // safe to show publicly. Never put a secret or service_role key here.
  supabaseUrl: 'https://cimgcartxidjtcnoakhj.supabase.co', // https://xxxx.supabase.co
  supabaseKey: 'sb_publishable_X3HkXTOI7i7Qth8dU-DRBA_Lfn4wlQx', // sb_publishable_...

  // One line is shown beside the strip for each of the 4 poses.
  lines: [
    'Save me the seat next to you',
    'Two windows one winter',
    'Hold still I’m almost there',
    'Meet me on the other half',
  ],

  // Put an audio file you have the rights to in this folder and write its
  // name here, e.g. 'song.mp3'. Left empty, a built-in jingle plays.
  song: '',
  songStartsAt: 0, // seconds into the file

  secondsPerPose: 3,
};
