'use strict';

const { EventEmitter } = require('events');
const { expect } = require('chai');
const proxyquire = require('proxyquire');

const {
  getLambdaArn,
  getEnvironment,
} = require('../../../../../../../lib/plugins/aws/custom-resources/resources/utils');

describe('#getLambdaArn()', () => {
  it('should return the Lambda arn', () => {
    const partition = 'aws';
    const region = 'us-east-1';
    const accountId = '123456';
    const functionName = 'some-function';
    const arn = getLambdaArn(partition, region, accountId, functionName);

    expect(arn).to.equal('arn:aws:lambda:us-east-1:123456:function:some-function');
  });
});

describe('#getLambdaArn() govloud west', () => {
  it('should return the govcloud Lambda arn', () => {
    const partition = 'aws-us-gov';
    const region = 'us-gov-west-1';
    const accountId = '123456';
    const functionName = 'some-function';
    const arn = getLambdaArn(partition, region, accountId, functionName);

    expect(arn).to.equal('arn:aws-us-gov:lambda:us-gov-west-1:123456:function:some-function');
  });
});

describe('#getLambdaArn() govcloud east', () => {
  it('should return the govcloud Lambda arn', () => {
    const partition = 'aws-us-gov';
    const region = 'us-gov-east-1';
    const accountId = '123456';
    const functionName = 'some-function';
    const arn = getLambdaArn(partition, region, accountId, functionName);

    expect(arn).to.equal('arn:aws-us-gov:lambda:us-gov-east-1:123456:function:some-function');
  });
});

describe('#getLambdaArn() china region', () => {
  it('should return the china Lambda arn', () => {
    const partition = 'aws-cn';
    const region = 'cn-north-1';
    const accountId = '123456';
    const functionName = 'some-function';
    const arn = getLambdaArn(partition, region, accountId, functionName);

    expect(arn).to.equal('arn:aws-cn:lambda:cn-north-1:123456:function:some-function');
  });
});

describe('#getEnvironment()', () => {
  it('should return an object with information about the execution environment', () => {
    const context = {
      invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456:function:some-function',
    };
    const env = getEnvironment(context);

    expect(env).to.deep.equal({
      LambdaArn: 'arn:aws:lambda:us-east-1:123456:function:some-function',
      Partition: 'aws',
      Region: 'us-east-1',
      AccountId: '123456',
      LambdaName: 'some-function',
    });
  });
});

describe('#getEnvironment() govcloud east', () => {
  it('should return an object with information about the govcloud execution environment', () => {
    const context = {
      invokedFunctionArn: 'arn:aws-us-gov:lambda:us-gov-east-1:123456:function:some-function',
    };
    const env = getEnvironment(context);

    expect(env).to.deep.equal({
      LambdaArn: 'arn:aws-us-gov:lambda:us-gov-east-1:123456:function:some-function',
      Partition: 'aws-us-gov',
      Region: 'us-gov-east-1',
      AccountId: '123456',
      LambdaName: 'some-function',
    });
  });
});

describe('#getEnvironment() govcloud west', () => {
  it('should return an object with information about the govcloud execution environment', () => {
    const context = {
      invokedFunctionArn: 'arn:aws-us-gov:lambda:us-gov-west-1:123456:function:some-function',
    };
    const env = getEnvironment(context);

    expect(env).to.deep.equal({
      LambdaArn: 'arn:aws-us-gov:lambda:us-gov-west-1:123456:function:some-function',
      Partition: 'aws-us-gov',
      Region: 'us-gov-west-1',
      AccountId: '123456',
      LambdaName: 'some-function',
    });
  });
});

describe('#getEnvironment() china region', () => {
  it('should return an object with information about the china region execution environment', () => {
    const context = {
      invokedFunctionArn: 'arn:aws-cn:lambda:cn-north-1:123456:function:some-function',
    };
    const env = getEnvironment(context);

    expect(env).to.deep.equal({
      LambdaArn: 'arn:aws-cn:lambda:cn-north-1:123456:function:some-function',
      Partition: 'aws-cn',
      Region: 'cn-north-1',
      AccountId: '123456',
      LambdaName: 'some-function',
    });
  });
});

describe('#handlerWrapper()', () => {
  const event = {
    StackId: 'stack-id',
    RequestId: 'request-id',
    LogicalResourceId: 'logical-resource-id',
    ResponseURL: 'https://cloudformation-custom-resource-response-useast1.s3.amazonaws.com/path',
  };
  const context = {
    logStreamName: 'log-stream-name',
    invokedFunctionArn: 'arn:aws:lambda:us-east-1:123456:function:some-function',
  };

  const createHttpsStub = (requests) => ({
    request: (options, onResponse) => {
      const request = new EventEmitter();
      request.options = options;
      requests.push(request);
      request.write = (body) => {
        request.body = body;
      };
      request.end = () => {
        onResponse({
          statusCode: 200,
          headers: {},
        });
      };
      return request;
    },
  });

  it('should return a nodejs24-compatible async handler without callback parameter', async () => {
    const requests = [];
    const { handlerWrapper } = proxyquire(
      '../../../../../../../lib/plugins/aws/custom-resources/resources/utils',
      {
        https: createHttpsStub(requests),
      }
    );

    const wrapped = handlerWrapper(async () => ({ ok: true }), 'PhysicalResourceId');

    expect(wrapped.length).to.equal(2);

    const result = await wrapped(event, context);
    expect(result).to.deep.equal({ ok: true });
    expect(requests).to.have.length(1);

    const responseBody = JSON.parse(requests[0].body);
    expect(responseBody.Status).to.equal('SUCCESS');
    expect(responseBody.PhysicalResourceId).to.equal('PhysicalResourceId');
  });

  it('should send FAILED response when wrapped handler throws', async () => {
    const requests = [];
    const { handlerWrapper } = proxyquire(
      '../../../../../../../lib/plugins/aws/custom-resources/resources/utils',
      {
        https: createHttpsStub(requests),
      }
    );

    const wrapped = handlerWrapper(async () => {
      throw new Error('boom');
    }, 'PhysicalResourceId');

    const result = await wrapped(event, context);
    expect(result).to.deep.equal({});
    expect(requests).to.have.length(1);

    const responseBody = JSON.parse(requests[0].body);
    expect(responseBody.Status).to.equal('FAILED');
    expect(responseBody.Reason).to.contain('boom');
  });
});
