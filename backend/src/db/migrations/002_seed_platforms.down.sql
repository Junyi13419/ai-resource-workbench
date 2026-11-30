-- 回滚：移除一期 15 家平台种子（仅删种子平台，不影响运行期新增数据）
DELETE FROM platform WHERE name IN (
  'deepseek', 'kimi', 'zhipu', 'baidu_wenxin', 'aliyun_qianfan', 'minimax', 'baichuan', 'xiaomi_llm',
  'siliconflow', 'gitee_ai', 'liblibai', 'volcengine_voice', 'minimax_voice', 'modelscope', 'nvidia_nim'
);
