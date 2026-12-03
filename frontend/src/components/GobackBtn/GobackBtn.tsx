import { useNavigate } from 'react-router-dom';

const GobackBtn = () => {
  const navigate = useNavigate();

  const handleClick = () => {
    if (window.history.state && window.history.state.idx > 0) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  return (
    <button type="button" onClick={handleClick}>
      Back
    </button>
  );
};

export default GobackBtn;
