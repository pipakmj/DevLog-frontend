import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { clearSession, getResetToken } from '../api/session';
import { resetPassword } from '../api/authApi';

function ResetPassword() {
    const navigate = useNavigate();
    const resetToken = getResetToken();
    const [newPassword, setNewPassword] = useState("");
    const [checkPassword, setCheckPassword] = useState("");
   
    const isPasswordMatch = newPassword === checkPassword;
    if (!resetToken) return (
        <div className="auth-container">
            <div className="auth-card">
                <p>비밀번호를 변경하려면 이메일 인증을 다시 진행해 주세요.</p>
                <Link to="/forgot-password">인증 코드 요청하기</Link>
            </div>
        </div>
    );

    const handleSubmit = async (e) => {
        e.preventDefault();
        if (!newPassword || !isPasswordMatch) {
            alert("새 비밀번호와 확인란에 같은 비밀번호를 입력해 주세요.");
            return;
        }
        try {
            await resetPassword({
                token: resetToken,
                newPassword: newPassword
            });
            alert("비밀번호가 성공적으로 변경되었습니다. 다시 로그인해주세요.");
            clearSession();
            window.dispatchEvent(new Event("auth:expired"));
            navigate("/signin", { replace: true });
        } catch {
            alert("비밀번호 변경에 실패했습니다. 인증이 만료됐다면 코드를 다시 요청해 주세요.");
        }
    };
  return (
      <div className="auth-container">
          <div className='auth-card'>
              <div className='auth-header'>
                  <h1>DevLog</h1>
                  <p>새 비밀번호 설정</p>
              </div>
              <div className='input-group'>
                  <label>비밀번호 *</label>
                  <input
                      type="password"
                      placeholder="새로운 비밀번호"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                  />
              </div>
              <div className='input-group'>
                  <label>비밀번호 확인 *</label>
                  <input
                      type='password'
                      className='auth-input'
                      placeholder='••••••••'
                      required
                      value={checkPassword}
                      onChange={(e) => setCheckPassword(e.target.value)}
                  />
                  {!isPasswordMatch && (
                      <p className="error-message">비밀번호가 일치하지 않습니다</p>
                  )}
              </div>
              <form className='auth-form' onSubmit={handleSubmit}>
                  <button className='primary-btn' type="submit">변경하기</button>
              </form>
          </div>
      </div>
  )
}

export default ResetPassword
