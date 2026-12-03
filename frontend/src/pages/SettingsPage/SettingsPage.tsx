import GobackBtn from '../../components/GobackBtn/GobackBtn';
import PageTitle from '../../components/PageTitle/PageTitle';
import UserProfileForm from '../../components/UserProfileForm/UserProfileForm';
import css from './SettingsPage.module.css';

const SettingsPage = () => {
  return (
    <section className={css.page}>
      <GobackBtn />
      <PageTitle>Settings</PageTitle>
      <UserProfileForm />
    </section>
  );
};

export default SettingsPage;
