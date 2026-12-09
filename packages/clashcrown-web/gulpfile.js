const gulp = require('gulp');
const sass = require('gulp-sass');
const prefix = require('gulp-autoprefixer');
const sourcemaps = require('gulp-sourcemaps');
const cleanCSS = require('gulp-clean-css');
const imagemin = require('gulp-imagemin');
const imageminPngquant = require('imagemin-pngquant');
const imageminZopfli = require('imagemin-zopfli');
const responsive = require('gulp-responsive');
const svgmin = require('gulp-svgmin');
const svgstore = require('gulp-svgstore');
const rename = require('gulp-rename');
const cheerio = require('gulp-cheerio');
const webpackStream = require('webpack-stream');
const webpackConfig = require('./client/webpack.config.js');
const gprint = require('gulp-print');
const del = require('del');
const vinylPaths = require('vinyl-paths');

// These tasks will be run when you just type "gulp"
gulp.task('default', [ 'styles', 'images', 'fonts', 'webpack' ]);

gulp.task('watch', () => {
  gulp.watch('client/sass/**/*.scss', ['styles'])
})

// Transpile SASS to CSS
gulp.task('styles', () => {
  gulp.src('client/sass/**/*.scss')
      .pipe(sourcemaps.init())
      .pipe(sass({
        onError: printError,
        outputStyle: 'compressed',
        includePaths: ['node_modules']
      }))
      .pipe(prefix({ browsers: ['last 2 versions'] }))
      .pipe(cleanCSS({ compatibility: 'ie8' }))
      .pipe(sourcemaps.write('.', { includeContent: false }))
      .pipe(gulp.dest('dist/wwwroot/css'));
});

function printError(err) {
  console.error(err)
}

// Copy Fonts
gulp.task('fonts', () => {
  gulp.src('client/fonts/**/*')
      .pipe(gulp.dest('dist/wwwroot/fonts'));
});

// Minify source images and then create responsive images
gulp.task('images', () => {
  gulp.src('client/img/**/*')
      .pipe(responsive({
        'clash-royale/**/*': [
          {
            width: '100%',
            height: '100%',
            rename: { suffix: '-large' }
          },
          {
            width: '50%',
            height: '50%',
            rename: { suffix: '-medium' }
          },
          {
            width: '25%',
            height: '25%',
            rename: { suffix: '-small' }
          },
          {
            height: 16,
            min: true,
            rename: { suffix: '-tiny' }
          }
        ],
        '**/*': [{}]
      }, {
        withMetadata: false
      }))
      .pipe(imagemin([
        //png
        imageminPngquant({
          speed: 3,
          quality: 50 //lossy settings
        }),
        imageminZopfli({
          more: true
        }),
        imagemin.gifsicle({
          interlaced: true,
          optimizationLevel: 3
        }),
        //svg
        imagemin.svgo({
          plugins: [{
              removeViewBox: false
          }]
        }),
        imagemin.jpegtran({
          progressive: true
        })
      ]))
      .pipe(gulp.dest('dist/wwwroot/img'));

  gulp.src('client/svg/**/*.svg')
      .pipe(rename({prefix: 'shape-'}))
      .pipe(svgmin())
      .pipe(svgstore())
      .pipe(cheerio({
        run: function ($) {
          $('svg').attr('style', 'display:none');
        },
        parserOptions: { xmlMode: true }
      }))
      .pipe(rename('shapes.svg'))
      .pipe(gulp.dest('dist/wwwroot/svg'));

  gulp.src('client/flags/**/*.svg')
      .pipe(gulp.dest('dist/wwwroot/flags'));
});

// Webpack tasks
const webpackPaths = {
  src: './client/js',
  build: './dist/wwwroot/js'
}

gulp.task('clean', () => {
  return gulp.src(`${webpackPaths.build}/**/*`)
    .pipe(gprint())
    .pipe(vinylPaths(del));
})

gulp.task('webpack', () => {
  return webpackStream(webpackConfig)
    .pipe(gulp.dest(webpackPaths.build));
});
