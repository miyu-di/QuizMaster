import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChangeEvent } from 'react';
import { useForm } from 'react-hook-form';
import { yupResolver } from '@hookform/resolvers/yup';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { useAppDispatch, useAppSelector } from '../../redux/hooks';
import { selectUser } from '../../redux/auth/selectors';
import { updateProfile } from '../../redux/auth/operations';
import { settingsSchema } from '../../validation/settingsSchema';
import type { SettingsFormValues } from '../../validation/settingsSchema';
import css from './UserProfileForm.module.css';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_SIZE = 2 * 1024 * 1024; // 2 МБ

const UserProfileForm = () => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const user = useAppSelector(selectUser);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isValid, isSubmitting },
  } = useForm<SettingsFormValues>({
    resolver: yupResolver(settingsSchema),
    mode: 'onChange',
    defaultValues: { userName: user?.name ?? '' },
  });

  const preview = useMemo(
    () => (avatarFile ? URL.createObjectURL(avatarFile) : null),
    [avatarFile],
  );

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  if (!user) return null;

  const nameChanged = watch('userName').trim() !== user.name;
  const canSave = isValid && (nameChanged || avatarFile !== null) && !isSubmitting;
  const avatarSrc = preview ?? user.avatarURL ?? null;

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      toast.error('Only JPG, PNG or WEBP images are allowed');
      event.target.value = '';
      return;
    }
    if (file.size > MAX_SIZE) {
      toast.error('Image must be 2 MB or smaller');
      event.target.value = '';
      return;
    }

    setAvatarFile(file);
  };

  const onSubmit = async (values: SettingsFormValues) => {
    try {
      await dispatch(
        updateProfile({
          name: nameChanged ? values.userName.trim() : undefined,
          avatarFile: avatarFile ?? undefined,
        }),
      ).unwrap();

      toast.success('Profile updated');
      navigate('/');
    } catch (message) {
      toast.error(String(message));
    }
  };

  return (
    <form className={css.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className={css.avatarWrapper}>
        {avatarSrc ? (
          <img src={avatarSrc} alt="Your avatar" className={css.avatar} />
        ) : (
          <div className={css.avatarPlaceholder} aria-hidden="true">
            {user.name.charAt(0).toUpperCase()}
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className={css.fileInput}
          onChange={handleFileChange}
        />
        <button
          type="button"
          className={css.addPhotoButton}
          aria-label="Change photo"
          onClick={() => fileInputRef.current?.click()}
        >
          +
        </button>
      </div>

      <div className={css.fields}>
        <div className={css.field}>
          <input
            type="text"
            placeholder="Name"
            aria-label="Name"
            autoComplete="name"
            className={`${css.input} ${errors.userName ? css.inputError : ''}`}
            {...register('userName')}
          />
          <span className={css.error}>{errors.userName?.message}</span>
        </div>

        <div className={css.field}>
          <input
            type="email"
            aria-label="Email"
            value={user.email}
            readOnly
            disabled
            className={css.input}
          />
        </div>
      </div>

      <button type="submit" className={css.saveButton} disabled={!canSave}>
        {isSubmitting ? 'Saving...' : 'Save'}
      </button>
    </form>
  );
};

export default UserProfileForm;
