'use strict';

const fs = require('fs');

/**
 * Read and parse a JSON file.
 * @param {string} filePath Absolute or relative path to JSON file.
 * @returns {Object} Parsed JSON object.
 */
function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

/**
 * Whether a version's release notification is complete.
 * @param {Object} notifications release-notifications.json object.
 * @param {string} version Version string from package.template.json.
 * @returns {boolean} True when entry exists with non-empty title/body.
 */
function hasValidNotification(notifications, version) {
  const entry = notifications && notifications[version];
  const title = entry && typeof entry.title === 'string' ? entry.title.trim() : '';
  const body = entry && typeof entry.body === 'string' ? entry.body.trim() : '';
  return Boolean(title && body);
}

/**
 * Every manifest key whose entry prepare-package.sh would throw on.
 *
 * prepare-package.sh normalizes EVERY entry at or below the built version, not
 * just the current one, so a half-filled older entry aborts the release build
 * after the tag is cut. All keys are checked — a stricter bar than "at or
 * below", which would have to mirror prepare-package's semver parsing exactly
 * (a non-numeric key like "next" sorts as 0.0.0 there and IS normalized).
 *
 * @param {Object} notifications release-notifications.json object.
 * @returns {string[]} The broken keys, in manifest order.
 */
function brokenNotificationKeys(notifications) {
  return Object.keys(notifications).filter((key) => !hasValidNotification(notifications, key));
}

function main() {
  const pkg = readJson('package.template.json');
  const notifications = readJson('release-notifications.json');

  const version = String(pkg.version || '').trim();
  if (!version) {
    throw new Error('package.template.json must contain a non-empty "version"');
  }

  // prepare-package.sh throws on a manifest that is not a plain object.
  if (notifications === null || typeof notifications !== 'object' || Array.isArray(notifications)) {
    throw new Error('release-notifications.json must be a JSON object keyed by version');
  }

  // A broken entry fails whatever version it is keyed by: prepare-package.sh throws
  // on one, so waving it through here would only move the same failure to the build.
  const broken = brokenNotificationKeys(notifications);
  if (broken.length) {
    throw new Error(
      broken.map((key) => `release-notifications.json["${key}"]`).join(', ') +
      ` ${broken.length === 1 ? 'is' : 'are'} invalid. Each entry must be an object whose ` +
      `"title" and "body" are both non-empty — fill it in, or drop the entry.`
    );
  }

  // No release owes one: the owner asks for it (RELEASE.md, Boot toast).
  if (!Object.prototype.hasOwnProperty.call(notifications, version)) {
    console.log(
      `No release notification for ${version}, so its update shows no message of its own on the watch. ` +
      `The public.news row still is not optional.`
    );
    return;
  }

  console.log(`Release notification is valid for ${version}.`);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

module.exports = {
  hasValidNotification: hasValidNotification,
  brokenNotificationKeys: brokenNotificationKeys,
  readJson: readJson,
  main: main
};
