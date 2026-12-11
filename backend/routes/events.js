const crypto = require('crypto');
const express = require('express');
const path = require('path');
const multer = require('multer');
const db = require('../db');
const asyncHandler = require('../async-handler');
const { verifyToken } = require('./auth');

const router = express.Router();
const ORGANIZER_ROLES = ['admin', 'hod', 'faculty', 'instructor'];

const photoTypes = {
  'image/jpeg': { extension: 'jpg', matches: buffer =>
    buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff },
  'image/png': { extension: 'png', matches: buffer =>
    buffer.length >= 8 && buffer.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) },
  'image/webp': { extension: 'webp', matches: buffer =>
    buffer.length >= 12 && buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP' },
  'image/gif': { extension: 'gif', matches: buffer =>
    buffer.length >= 6 && ['GIF87a', 'GIF89a'].includes(buffer.toString('ascii', 0, 6)) }
};

const galleryMediaTypes = {
  ...Object.fromEntries(
    Object.entries(photoTypes).map(([k, v]) => [k, { ...v, mediaType: 'image' }])
  ),
  'video/mp4': {
    extension: 'mp4',
    mediaType: 'video',
    matches: buffer => buffer.length >= 8 && buffer.toString('ascii', 4, 8) === 'ftyp'
  },
  'video/x-m4v': {
    extension: 'm4v',
    mediaType: 'video',
    matches: buffer => buffer.length >= 8 && buffer.toString('ascii', 4, 8) === 'ftyp'
  },
  'video/quicktime': {
    extension: 'mov',
    mediaType: 'video',
    matches: buffer => buffer.length >= 8 && buffer.toString('ascii', 4, 8) === 'ftyp'
  },
  'video/webm': {
    extension: 'webm',
    mediaType: 'video',
    matches: buffer => buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3
  }
};

const eventPhotoUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1, fields: 5, fieldSize: 1024 },
  fileFilter: (req, file, callback) => {
    if (!photoTypes[file.mimetype]) {
      return callback(new Error('Choose a JPG, PNG, WEBP, or GIF image.'));
    }
    callback(null, true);
  }
});

const eventGalleryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 35 * 1024 * 1024, files: 1, fields: 3, fieldSize: 1024 },
  fileFilter: (req, file, callback) => {
    if (!galleryMediaTypes[file.mimetype]) {
      return callback(new Error('Choose a JPG, PNG, WEBP, GIF image or MP4, WEBM, MOV video.'));
    }
    callback(null, true);
  }
});

router.use(verifyToken);

function requireEventOrganizer(req, res, next) {
  if (!ORGANIZER_ROLES.includes(req.user.role)) {
    return res.status(403).json({ error: 'Only Admin, HOD, and Faculty can publish events or upload gallery media.' });
  }
  next();
}

function parseEventPhoto(req, res, next) {
  eventPhotoUpload.single('photo')(req, res, error => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'The photo must be 5 MB or smaller.' });
    }
    if (error instanceof multer.MulterError || error.message.startsWith('Choose a ')) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  });
}

function parseEventGalleryMedia(req, res, next) {
  eventGalleryUpload.single('media')(req, res, error => {
    if (!error) return next();
    if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
      return res.status(413).json({ error: 'Gallery media must be 35 MB or smaller.' });
    }
    if (error instanceof multer.MulterError || error.message.startsWith('Choose a ')) {
      return res.status(400).json({ error: error.message });
    }
    next(error);
  });
}

router.get('/', asyncHandler(async (req, res) => {
  const data = await db.read();
  const events = data.events.slice().sort((a, b) => {
    const aDate = new Date(`${a.date}T${a.time || '00:00'}`);
    const bDate = new Date(`${b.date}T${b.time || '00:00'}`);
    return aDate - bDate;
  }).map(event => {
    const rsvps = Array.isArray(event.rsvps) ? event.rsvps : [];
    const gallery = Array.isArray(event.gallery) ? event.gallery : [];
    const userRsvp = rsvps.find(entry => entry.userId === req.user.id);
    return {
      ...event,
      gallery,
      rsvps: rsvps.map(({ userId, name, status, updatedAt }) => ({
        userId, name, status, updatedAt
      })),
      userRegistration: userRsvp?.registration
        ? {
            name: userRsvp.registration.name,
            email: userRsvp.registration.email,
            program: userRsvp.registration.program
          }
        : null,
      attendingCount: rsvps.filter(entry => entry.status === 'going').length,
      registeredCount: rsvps.filter(entry =>
        entry.status === 'going' && entry.registration).length,
      interestedCount: rsvps.filter(entry => entry.status === 'interested').length,
      declinedCount: rsvps.filter(entry => entry.status === 'not_going').length,
      userRsvp: userRsvp ? userRsvp.status : null
    };
  });
  res.json(events);
}));

router.get('/:id/registrations', asyncHandler(async (req, res) => {
  const data = await db.read();
  const event = data.events.find(entry => entry.id === req.params.id);
  if (!event) return res.status(404).json({ error: 'Event not found.' });
  if (event.organizerId !== req.user.id && !['admin', 'hod'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Only the event organizer, HOD, or admin can view registrations.' });
  }

  const registrations = (Array.isArray(event.rsvps) ? event.rsvps : [])
    .filter(entry => entry.status === 'going' && entry.registration)
    .map(entry => ({
      name: entry.registration.name,
      email: entry.registration.email,
      program: entry.registration.program,
      registeredAt: entry.updatedAt
    }));
  res.json({ registrations });
}));

router.post('/', requireEventOrganizer, parseEventPhoto, asyncHandler(async (req, res, next) => {
  const { title, date, time, location, description } = req.body || {};
  const cleanTitle = String(title || '').trim();
  const cleanLocation = String(location || '').trim();
  const cleanDescription = String(description || '').trim();

  if (!cleanTitle || !date || !time || !cleanLocation) {
    return res.status(400).json({ error: 'Event title, date, time, and location are required.' });
  }

  const dateParts = String(date).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeParts = String(time).match(/^(\d{2}):(\d{2})$/);
  const eventDate = new Date(`${date}T${time}`);
  const validDate = dateParts && eventDate.getFullYear() === Number(dateParts[1]) &&
    eventDate.getMonth() + 1 === Number(dateParts[2]) &&
    eventDate.getDate() === Number(dateParts[3]);
  const validTime = timeParts && Number(timeParts[1]) < 24 && Number(timeParts[2]) < 60;
  if (!validDate || !validTime || Number.isNaN(eventDate.getTime())) {
    return res.status(400).json({ error: 'Please use a valid date and time.' });
  }
  if (cleanTitle.length > 80 || cleanLocation.length > 80 || cleanDescription.length > 280) {
    return res.status(400).json({ error: 'Event details exceed the allowed length.' });
  }

  let photoUrl;
  let photoFilename;
  if (req.file) {
    const photoType = photoTypes[req.file.mimetype];
    if (!photoType.matches(req.file.buffer)) {
      return res.status(400).json({ error: 'The uploaded file is not a valid image.' });
    }
    photoFilename = `${crypto.randomUUID()}.${photoType.extension}`;
    try {
      await db.savePhoto(photoFilename, req.file.mimetype, req.file.buffer);
      photoUrl = `/uploads/events/${photoFilename}`;
    } catch (error) {
      return next(error);
    }
  }

  let event;
  try {
    event = {
      id: crypto.randomUUID(),
      title: cleanTitle,
      date,
      time,
      location: cleanLocation,
      description: cleanDescription || 'No extra details provided.',
      organizer: req.user.name,
      organizerId: req.user.id,
      rsvps: [],
      gallery: [],
      createdAt: new Date().toISOString(),
      ...(photoUrl ? { photo: photoUrl } : {})
    };
    await db.update(data => data.events.unshift(event));
  } catch (error) {
    if (photoFilename) {
      try {
        await db.deletePhoto(photoFilename);
      } catch (cleanupError) {
        if (cleanupError.code !== 'ENOENT') console.error('Unable to remove unsaved event photo:', cleanupError);
      }
    }
    return next(error);
  }

  res.status(201).json(event);
}));

router.post('/:id/media', requireEventOrganizer, parseEventGalleryMedia, asyncHandler(async (req, res, next) => {
  if (!req.file) {
    return res.status(400).json({ error: 'Choose an image or video file to upload.' });
  }

  const mediaSpec = galleryMediaTypes[req.file.mimetype];
  if (!mediaSpec || !mediaSpec.matches(req.file.buffer)) {
    return res.status(400).json({ error: 'The uploaded file is not a valid supported image or video.' });
  }

  if (mediaSpec.mediaType === 'image' && req.file.size > 10 * 1024 * 1024) {
    return res.status(413).json({ error: 'Gallery images must be 10 MB or smaller.' });
  }

  const caption = typeof req.body?.caption === 'string' ? req.body.caption.trim().slice(0, 140) : '';
  const filename = `${crypto.randomUUID()}.${mediaSpec.extension}`;

  const dataCheck = await db.read();
  if (!dataCheck.events.some(entry => entry.id === req.params.id)) {
    return res.status(404).json({ error: 'Event not found.' });
  }

  try {
    await db.saveEventMedia(filename, req.file.mimetype, req.file.buffer);
  } catch (err) {
    return next(err);
  }

  const item = {
    id: crypto.randomUUID(),
    url: `/uploads/event-media/${filename}`,
    mediaType: mediaSpec.mediaType,
    caption,
    uploadedBy: req.user.name,
    uploadedById: req.user.id,
    uploadedByRole: req.user.role,
    uploadedAt: new Date().toISOString()
  };

  try {
    const saved = await db.update(data => {
      const event = data.events.find(entry => entry.id === req.params.id);
      if (!event) return false;
      event.gallery = Array.isArray(event.gallery) ? event.gallery : [];
      event.gallery.unshift(item);
      return true;
    });
    if (!saved) {
      await db.deleteEventMedia(filename);
      return res.status(404).json({ error: 'Event not found.' });
    }
  } catch (err) {
    try { await db.deleteEventMedia(filename); } catch {}
    return next(err);
  }

  res.status(201).json({ message: 'Gallery media uploaded.', item });
}));

router.delete('/:id/media/:mediaId', requireEventOrganizer, asyncHandler(async (req, res) => {
  const outcome = await db.update(data => {
    const event = data.events.find(entry => entry.id === req.params.id);
    if (!event) return { error: 'missing' };
    const gallery = Array.isArray(event.gallery) ? event.gallery : [];
    const idx = gallery.findIndex(m => m.id === req.params.mediaId);
    if (idx === -1) return { error: 'missing_media' };
    const item = gallery[idx];
    if (item.uploadedById !== req.user.id && !['admin', 'hod'].includes(req.user.role)) {
      return { error: 'forbidden' };
    }
    gallery.splice(idx, 1);
    event.gallery = gallery;
    return { item };
  });

  if (outcome.error === 'missing' || outcome.error === 'missing_media') {
    return res.status(404).json({ error: 'Media item not found.' });
  }
  if (outcome.error === 'forbidden') {
    return res.status(403).json({ error: 'You cannot delete this media item.' });
  }

  if (outcome.item.url && outcome.item.url.startsWith('/uploads/event-media/')) {
    try {
      await db.deleteEventMedia(path.basename(outcome.item.url));
    } catch {}
  }

  res.json({ message: 'Gallery item removed.' });
}));

router.post('/:id/rsvp', asyncHandler(async (req, res) => {
  const status = String(req.body?.status || '').trim();
  if (!['going', 'interested', 'not_going'].includes(status)) {
    return res.status(400).json({ error: 'Choose a valid RSVP status.' });
  }

  let registration;
  if (status === 'going') {
    const details = req.body?.registration;
    const name = String(details?.name || '').trim();
    const email = String(details?.email || '').trim().toLowerCase();
    const program = String(details?.program || '').trim();
    if (!name || name.length > 80 || !email || email.length > 120 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || program.length > 80) {
      return res.status(400).json({
        error: 'Enter a valid name and email. Course or year must be 80 characters or fewer.'
      });
    }
    registration = { name, email, program };
  }

  const outcome = await db.update(data => {
    const event = data.events.find(entry => entry.id === req.params.id);
    if (!event) return null;

    const rsvps = Array.isArray(event.rsvps) ? event.rsvps : [];
    const existing = rsvps.find(entry => entry.userId === req.user.id);
    if (existing) {
      existing.status = status;
      existing.name = req.user.name;
      existing.updatedAt = new Date().toISOString();
      if (registration) existing.registration = registration;
      else delete existing.registration;
    } else {
      rsvps.push({
        userId: req.user.id,
        name: req.user.name,
        status,
        ...(registration ? { registration } : {}),
        updatedAt: new Date().toISOString()
      });
    }
    event.rsvps = rsvps;
    return {
      eventId: event.id,
      status,
      attendingCount: rsvps.filter(entry => entry.status === 'going').length,
      interestedCount: rsvps.filter(entry => entry.status === 'interested').length,
      declinedCount: rsvps.filter(entry => entry.status === 'not_going').length
    };
  });

  if (!outcome) return res.status(404).json({ error: 'Event not found.' });
  res.json(outcome);
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const outcome = await db.update(data => {
    const event = data.events.find(entry => entry.id === req.params.id);
    if (!event) return { error: 'missing' };
    if (event.organizerId !== req.user.id && !['admin', 'hod'].includes(req.user.role)) {
      return { error: 'forbidden' };
    }
    data.events = data.events.filter(entry => entry.id !== req.params.id);
    return { event };
  });

  if (outcome.error === 'missing') {
    return res.status(404).json({ error: 'Event not found.' });
  }
  if (outcome.error === 'forbidden') {
    return res.status(403).json({ error: 'Only the event organizer, HOD, or admin can remove it.' });
  }

  const { event } = outcome;
  if (event.photo && /^\/uploads\/events\/[0-9a-f-]+\.(jpg|png|webp|gif)$/i.test(event.photo)) {
    try {
      await db.deletePhoto(path.basename(event.photo));
    } catch (error) {
      console.error('Unable to remove deleted event photo:', error);
    }
  }
  for (const item of (Array.isArray(event.gallery) ? event.gallery : [])) {
    if (item.url && item.url.startsWith('/uploads/event-media/')) {
      try { await db.deleteEventMedia(path.basename(item.url)); } catch {}
    }
  }
  res.json({ message: 'Event removed.' });
}));

module.exports = router;
