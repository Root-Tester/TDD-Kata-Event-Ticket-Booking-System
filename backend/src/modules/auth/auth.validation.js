import { z } from 'zod';

export const registrationSchema = z.object({
  name: z.string().trim().min(1, 'Name is required'),
  email: z.string().trim().toLowerCase().email('Invalid email address'),
  password: z.string().min(8, 'Password must contain at least 8 characters'),
  confirmPassword: z.string().min(1, 'Confirm password is required').optional(),
  confirm_password: z.string().min(1, 'Confirm password is required').optional(),
  contactNumber: z.string().trim().optional(),
  contact_number: z.string().trim().optional(),
  termsAccepted: z.boolean().optional(),
  terms_accepted: z.boolean().optional(),
  accountType: z.enum(['customer', 'organiser', 'admin']).optional(),
  role: z.enum(['customer', 'organiser', 'admin']).optional(),
  organisationName: z.string().trim().optional(),
  organisation_name: z.string().trim().optional(),
  organisationDescription: z.string().trim().optional(),
  organisation_description: z.string().trim().optional(),
  organisationLocation: z.string().trim().optional(),
  organisation_location: z.string().trim().optional(),
  organisationWebsite: z.string().trim().optional(),
  organisation_website: z.string().trim().optional(),
  administrativeDesignation: z.string().trim().optional(),
  administrative_designation: z.string().trim().optional(),
}).superRefine((value, ctx) => {
  const confirmPassword =
    value.confirmPassword ?? value.confirm_password;
  if (!confirmPassword) {
    ctx.addIssue({
      code: 'custom',
      message: 'Confirm password is required',
      path: ['confirmPassword'],
    });
  } else if (confirmPassword !== value.password) {
    ctx.addIssue({
      code: 'custom',
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    });
  }

  const termsAccepted =
    value.termsAccepted ?? value.terms_accepted;
  if (termsAccepted !== true) {
    ctx.addIssue({
      code: 'custom',
      message: 'Terms acceptance is required',
      path: ['termsAccepted'],
    });
  }

  const accountType = value.accountType ?? value.role ?? 'customer';
  const contactNumber =
    value.contactNumber ?? value.contact_number;
  if (!contactNumber) {
    ctx.addIssue({
      code: 'custom',
      message: 'Contact number is required',
      path: ['contactNumber'],
    });
  }

  if (
    accountType === 'organiser' &&
    !(value.organisationName ?? value.organisation_name)
  ) {
    ctx.addIssue({
      code: 'custom',
      message: 'Organisation name is required',
      path: ['organisationName'],
    });
  }
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Invalid email address'),

  password: z.string().min(1, 'Password is required'),
});

export const profileUpdateSchema = z.object({
  name: z.string().trim().min(1).optional(),
  email: z.string().trim().toLowerCase().email().optional(),
  contactNumber: z.string().trim().optional(),
  contact_number: z.string().trim().optional(),
  organisationName: z.string().trim().optional(),
  organisation_name: z.string().trim().optional(),
  organisationDescription: z.string().trim().optional(),
  organisation_description: z.string().trim().optional(),
  organisationLocation: z.string().trim().optional(),
  organisation_location: z.string().trim().optional(),
  organisationWebsite: z.string().trim().optional(),
  organisation_website: z.string().trim().optional(),
  administrativeDesignation: z.string().trim().optional(),
  administrative_designation: z.string().trim().optional(),
  profileImage: z.string().trim().optional(),
  profile_image: z.string().trim().optional(),
}).refine(
  (value) => Object.keys(value).length > 0,
  'At least one profile field is required'
);

export const passwordChangeSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'New password must contain at least 8 characters'),
  confirmPassword: z.string().min(8, 'Confirm password is required').optional(),
  confirm_password: z.string().min(8, 'Confirm password is required').optional(),
}).superRefine((value, ctx) => {
  const confirmation =
    value.confirmPassword ?? value.confirm_password;
  if (confirmation && confirmation !== value.newPassword) {
    ctx.addIssue({
      code: 'custom',
      message: 'Passwords do not match',
      path: ['confirmPassword'],
    });
  }
});