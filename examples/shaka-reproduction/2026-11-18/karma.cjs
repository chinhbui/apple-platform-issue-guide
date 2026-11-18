const path=require('node:path');
module.exports=config=>{
  const source=process.env.SHAKA_REPRO_SOURCE;
  if(!source)throw new Error('Use reproduce.mjs to set SHAKA_REPRO_SOURCE');
  process.chdir(source);
  require(path.join(source,'karma.conf.js'))(config);
  config.set({basePath:source,plugins:[...config.plugins,require('karma-chrome-launcher')],
    browsers:['ChromeHeadless'],singleRun:true,autoWatch:false,colors:false,
    browserConsoleLogOptions:{level:'error',terminal:true}});
};
