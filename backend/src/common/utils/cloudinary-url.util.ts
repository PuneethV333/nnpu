/**
 * A Cloudinary delivery URL, as returned by an unsigned upload from the app.
 *
 * Deliberately NOT a free `@IsUrl()`. These values are written by users and
 * then rendered in other people's screens — profile pictures across rosters and
 * exam timetable images in announcements. An arbitrary URL there is an image
 * load every viewer's device performs against a host the uploader chose, which
 * leaks IP addresses and makes the field a tracking pixel. Pinning the host to
 * Cloudinary's delivery domain keeps the columns to images this school's own
 * account is serving.
 *
 * Only `res.cloudinary.com` is accepted. A private CDN distribution or a custom
 * CNAME would serve from a different host and has to be added here explicitly.
 */
export const CLOUDINARY_DELIVERY_URL =
  /^https:\/\/res\.cloudinary\.com\/[A-Za-z0-9_-]+\/image\/upload\/\S+$/;
