import { StreamLab } from './hardening/StreamLab';
import { UploadCheck } from './hardening/UploadCheck';
import './hardening/hardening.css';

export default function Bonus4Hardening() {
  return (
    <>
      <StreamLab />
      <UploadCheck />
    </>
  );
}
