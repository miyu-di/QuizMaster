import * as yup from 'yup';

export const settingsSchema = yup.object({
  userName: yup
    .string()
    .trim()
    .min(1, 'Name is required')
    .max(32, 'Name must be at most 32 characters')
    .required('Name is required'),
});

export type SettingsFormValues = yup.InferType<typeof settingsSchema>;
