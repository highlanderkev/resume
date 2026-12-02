/**
 * Resume Pipeline - Programmatic API
 * Exports all pipeline modules for use by AI agents and other scripts.
 */

'use strict';

const ResumeExtractor = require('./src/extract-resumes.js');
const ResumeParser = require('./src/resume-parser.js');
const PipelineOrchestrator = require('./src/pipeline.js');
const generateSite = require('./src/generate-site.js');

module.exports = {
  ResumeExtractor,
  ResumeParser,
  PipelineOrchestrator,
  generateSite
};
